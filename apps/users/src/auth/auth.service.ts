import { status } from '@grpc/grpc-js';
import { Injectable } from '@nestjs/common';
import { Prisma } from '@wallet-bank/users-db';
import { compare, hash } from 'bcrypt';
import type {
  LoginRequest,
  RegisterRequest,
  Session,
  VerificationRequest,
} from 'libs/contracts/auth';
import type { UserProfile } from 'libs/contracts/dashboard';
import { rpcError } from 'libs/common/errors';
import { PrismaService } from '../database/prisma.service';
import { OutboxRelay, USER_REGISTERED } from '../outbox/outbox.relay';
import { SessionService } from './session.service';
import { VerificationService } from './verification.service';

const BCRYPT_COST = 12;

@Injectable()
export class AuthService {
  // Compared against when the email is unknown, so both cases take as long.
  private readonly decoyHash = hash('no such user', BCRYPT_COST);

  constructor(
    private readonly prisma: PrismaService,
    private readonly verification: VerificationService,
    private readonly sessions: SessionService,
    private readonly outbox: OutboxRelay,
  ) {}

  async register(request: RegisterRequest): Promise<void> {
    const { firstName, lastName, email, phoneNumber } = request;
    const password = await hash(request.password, BCRYPT_COST);

    try {
      const user = await this.prisma.$transaction(async (tx) => {
        const created = await tx.user.create({
          data: {
            firstName,
            lastName,
            email,
            phoneNumber,
            password,
            status: 'pending',
            kycProfile: { create: { status: 'pending' } },
          },
        });
        await tx.outboxEvent.create({
          data: {
            type: USER_REGISTERED,
            payload: {
              userId: created.id,
              holderName: `${firstName} ${lastName}`,
            },
          },
        });
        await tx.auditLog.create({
          data: { action: 'user.registered', userId: created.id },
        });
        return created;
      });
      this.outbox.wake();
      this.verification.requestCode(user.id);
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw rpcError(
          status.ALREADY_EXISTS,
          'That email or phone number is already registered',
        );
      }
      throw error;
    }
  }

  /** Silent when there is nothing to send, so it cannot be used to find users. */
  async resendVerification(email: string): Promise<void> {
    const user = await this.findByEmail(email);
    if (user && !user.emailVerifiedAt) {
      this.verification.requestCode(user.id);
    }
  }

  async verify({ email, code }: VerificationRequest): Promise<void> {
    const user = await this.findByEmail(email);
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
    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: user.id },
        data: {
          emailVerifiedAt: new Date(),
          isActive: true,
          status: 'active',
        },
      }),
      this.prisma.auditLog.create({
        data: { action: 'user.verified', userId: user.id },
      }),
    ]);
  }

  async login({ email, password }: LoginRequest): Promise<Session> {
    const user = await this.findByEmail(email);
    const matches = await compare(
      password,
      user?.password ?? (await this.decoyHash),
    );
    if (!user || !matches) {
      if (user) await this.audit('user.login_failed', user.id);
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
    await this.audit('user.login', user.id);
    return this.sessions.start(user.id);
  }

  async profile(userId: string): Promise<UserProfile> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw rpcError(status.NOT_FOUND, 'User not found');
    return {
      id: user.id,
      firstName: user.firstName ?? '',
      lastName: user.lastName ?? '',
      email: user.email,
      phoneNumber: user.phoneNumber,
    };
  }

  private findByEmail(email: string) {
    return this.prisma.user.findUnique({ where: { email } });
  }

  private audit(action: string, userId: string) {
    return this.prisma.auditLog.create({ data: { action, userId } });
  }
}
