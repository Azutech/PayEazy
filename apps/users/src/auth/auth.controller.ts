import { Controller } from '@nestjs/common';
import { GrpcMethod, Payload } from '@nestjs/microservices';
import { ZodPipe } from 'libs/common/zod.pipe';
import {
  type EmailRequest,
  emailSchema,
  type LoginRequest,
  loginSchema,
  type RefreshRequest,
  refreshSchema,
  type RegisterRequest,
  registerSchema,
  type Session,
  type VerificationRequest,
  verificationSchema,
} from 'libs/contracts/auth';
import {
  type OwnerRequest,
  ownerSchema,
  type UserProfile,
} from 'libs/contracts/dashboard';
import type { Acknowledgement } from 'libs/contracts/message';
import { AuthService } from './auth.service';
import { SessionService } from './session.service';

@Controller()
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly sessions: SessionService,
  ) {}

  @GrpcMethod('UserService', 'Register')
  async register(
    @Payload(new ZodPipe(registerSchema)) data: RegisterRequest,
  ): Promise<Acknowledgement> {
    await this.authService.register(data);
    return { message: 'Account created. Check your email for a code.' };
  }

  @GrpcMethod('UserService', 'ResendVerification')
  async resendVerification(
    @Payload(new ZodPipe(emailSchema)) data: EmailRequest,
  ): Promise<Acknowledgement> {
    await this.authService.resendVerification(data.email);
    return {
      message: 'If that account needs verifying, a code is on its way.',
    };
  }

  @GrpcMethod('UserService', 'Verification')
  async verification(
    @Payload(new ZodPipe(verificationSchema)) data: VerificationRequest,
  ): Promise<Acknowledgement> {
    await this.authService.verify(data);
    return { message: 'Email verified. You can sign in now.' };
  }

  @GrpcMethod('UserService', 'Login')
  login(
    @Payload(new ZodPipe(loginSchema)) data: LoginRequest,
  ): Promise<Session> {
    return this.authService.login(data);
  }

  @GrpcMethod('UserService', 'Refresh')
  refresh(
    @Payload(new ZodPipe(refreshSchema)) data: RefreshRequest,
  ): Promise<Session> {
    return this.sessions.rotate(data.refreshToken);
  }

  @GrpcMethod('UserService', 'Logout')
  async logout(
    @Payload(new ZodPipe(refreshSchema)) data: RefreshRequest,
  ): Promise<Acknowledgement> {
    await this.sessions.end(data.refreshToken);
    return { message: 'Signed out' };
  }

  @GrpcMethod('UserService', 'Profile')
  profile(
    @Payload(new ZodPipe(ownerSchema)) data: OwnerRequest,
  ): Promise<UserProfile> {
    return this.authService.profile(data.userId);
  }
}
