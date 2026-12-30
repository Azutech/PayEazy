import { Controller } from '@nestjs/common';
import { GrpcMethod } from '@nestjs/microservices';
import type {
  LoginRequest,
  Message,
  RegisterRequest,
  Session,
  UserProfile,
  VerificationRequest,
} from 'libs/common/contracts';
import { AuthService } from './auth.service';
import { SessionService } from './session.service';

@Controller()
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly sessions: SessionService,
  ) {}

  @GrpcMethod('UserService', 'Register')
  async register(data: RegisterRequest): Promise<Message> {
    await this.authService.register(data);
    return { message: 'Account created. Check your email for a code.' };
  }

  @GrpcMethod('UserService', 'ResendVerification')
  async resendVerification(data: { email: string }): Promise<Message> {
    await this.authService.resendVerification(data.email);
    return {
      message: 'If that account needs verifying, a code is on its way.',
    };
  }

  @GrpcMethod('UserService', 'Verification')
  async verification(data: VerificationRequest): Promise<Message> {
    await this.authService.verify(data);
    return { message: 'Email verified. You can sign in now.' };
  }

  @GrpcMethod('UserService', 'Login')
  login(data: LoginRequest): Promise<Session> {
    return this.authService.login(data);
  }

  @GrpcMethod('UserService', 'Refresh')
  refresh(data: { refreshToken: string }): Promise<Session> {
    return this.sessions.rotate(data.refreshToken);
  }

  @GrpcMethod('UserService', 'Logout')
  async logout(data: { refreshToken: string }): Promise<Message> {
    await this.sessions.end(data.refreshToken);
    return { message: 'Signed out' };
  }

  @GrpcMethod('UserService', 'Profile')
  profile(data: { userId: string }): Promise<UserProfile> {
    return this.authService.profile(data.userId);
  }
}
