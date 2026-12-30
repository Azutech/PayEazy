import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { grpcCall } from 'libs/common/grpc';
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
  type VerificationRequest,
  verificationSchema,
} from 'libs/contracts/auth';
import { GrpcClients } from '../../../infrastructure/clients/clients.module';
import { Public } from 'libs/guards/auth.guard';

const strict = () => Throttle({ default: { limit: 10, ttl: 60_000 } });

@Public()
@Controller('users')
export class AuthController {
  constructor(private readonly grpc: GrpcClients) {}

  @strict()
  @Post('register')
  register(@Body(new ZodPipe(registerSchema)) body: RegisterRequest) {
    return grpcCall(this.grpc.users.register, body);
  }

  @strict()
  @Post('verification')
  @HttpCode(200)
  verify(@Body(new ZodPipe(verificationSchema)) body: VerificationRequest) {
    return grpcCall(this.grpc.users.verification, body);
  }

  @strict()
  @Post('resend-verification')
  @HttpCode(200)
  resendVerification(@Body(new ZodPipe(emailSchema)) body: EmailRequest) {
    return grpcCall(this.grpc.users.resendVerification, body);
  }

  @strict()
  @Post('login')
  @HttpCode(200)
  login(@Body(new ZodPipe(loginSchema)) body: LoginRequest) {
    return grpcCall(this.grpc.users.login, body);
  }

  @Post('refresh')
  @HttpCode(200)
  refresh(@Body(new ZodPipe(refreshSchema)) body: RefreshRequest) {
    return grpcCall(this.grpc.users.refresh, body);
  }

  @Post('logout')
  @HttpCode(200)
  logout(@Body(new ZodPipe(refreshSchema)) body: RefreshRequest) {
    return grpcCall(this.grpc.users.logout, body);
  }
}
