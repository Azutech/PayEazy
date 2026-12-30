import { status } from '@grpc/grpc-js';
import { Injectable } from '@nestjs/common';
import { compare, hash } from 'bcrypt';
import type {
  LoginRequest,
  RegisterRequest,
  Session,
  VerificationRequest,
} from 'libs/contracts/auth';
import { rpcError } from 'libs/common/errors';
import { NotificationsPublisher } from 'libs/notifications/publisher/notifications.publisher';
import { OutboxRelayService } from '../../outbox/services/outbox-relay.service';
import { UsersRepository } from '../../users/repositories/users.repository';
import { SessionService } from './session.service';
import { VerificationService } from './verification.service';

const BCRYPT_COST = 12;

@Injectable()
export class AuthService {
  // Compared against when the email is unknown, so both cases take as long.
  private readonly decoyHash = hash('no such user', BCRYPT_COST);

  constructor(
    private readonly users: UsersRepository,
    private readonly verification: VerificationService,
    private readonly notifications: NotificationsPublisher,
    private readonly sessions: SessionService,
    private readonly outbox: OutboxRelayService,
  ) {}

  async register(request: RegisterRequest): Promise<void> {
    const password = await hash(request.password, BCRYPT_COST);
    const user = await this.users.register({ ...request, password });
    if (!user) {
      throw rpcError(
        status.ALREADY_EXISTS,
        'That email or phone number is already registered',
      );
    }
    this.outbox.wake();
    this.notifications.verificationCode(user.id);
  }

  /** Silent when there is nothing to send, so it cannot be used to find users. */
  async resendVerification(email: string): Promise<void> {
    const user = await this.users.findByEmail(email);
    if (user && !user.emailVerifiedAt) {
      this.notifications.verificationCode(user.id);
    }
  }

  async verify({ email, code }: VerificationRequest): Promise<void> {
    const user = await this.users.findByEmail(email);
    // Verifying works once. It must never reactivate a deactivated account.
    if (
      !user ||
      user.emailVerifiedAt ||
      !(await this.verification.consume(user.id, code))
    ) {
      throw rpcError(
        status.INVALID_ARGUMENT,
        'That code is wrong or has expired. Request a new one.',
      );
    }
    await this.users.activate(user.id);
  }

  async login({ email, password }: LoginRequest): Promise<Session> {
    const user = await this.users.findByEmail(email);
    const matches = await compare(
      password,
      user?.password ?? (await this.decoyHash),
    );
    if (!user || !matches) {
      if (user) await this.users.audit('user.login_failed', user.id);
      throw rpcError(status.UNAUTHENTICATED, 'Email or password is incorrect');
    }
    // Only someone who knows the password learns the account's state.
    if (!user.emailVerifiedAt) {
      throw rpcError(
        status.PERMISSION_DENIED,
        'Verify your email before signing in',
      );
    }
    if (!user.isActive) {
      throw rpcError(status.PERMISSION_DENIED, 'This account is deactivated');
    }
    await this.users.audit('user.login', user.id);
    return this.sessions.start(user.id);
  }
}
