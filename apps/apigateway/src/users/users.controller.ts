import { status } from '@grpc/grpc-js';
import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { WalletView } from 'libs/common/contracts';
import { grpcCall } from 'libs/common/grpc';
import { Public, UserId } from '../common/auth.guard';
import { Services } from '../common/clients';
import { isServiceError } from '../common/grpc-exception.filter';
import {
  EmailDto,
  LoginDto,
  RefreshDto,
  RegisterDto,
  VerificationDto,
} from './users.dto';

const strict = () => Throttle({ default: { limit: 10, ttl: 60_000 } });

@Controller('users')
export class UsersController {
  constructor(private readonly services: Services) {}

  @Public()
  @strict()
  @Post('register')
  register(@Body() body: RegisterDto) {
    return grpcCall(this.services.users.register, body);
  }

  @Public()
  @strict()
  @Post('verification')
  @HttpCode(200)
  verification(@Body() body: VerificationDto) {
    return grpcCall(this.services.users.verification, body);
  }

  @Public()
  @strict()
  @Post('resend-verification')
  @HttpCode(200)
  resendVerification(@Body() body: EmailDto) {
    return grpcCall(this.services.users.resendVerification, body);
  }

  @Public()
  @strict()
  @Post('login')
  @HttpCode(200)
  login(@Body() body: LoginDto) {
    return grpcCall(this.services.users.login, body);
  }

  @Public()
  @Post('refresh')
  @HttpCode(200)
  refresh(@Body() body: RefreshDto) {
    return grpcCall(this.services.users.refresh, body);
  }

  @Public()
  @Post('logout')
  @HttpCode(200)
  logout(@Body() body: RefreshDto) {
    return grpcCall(this.services.users.logout, body);
  }

  @Get('dashboard')
  async dashboard(@UserId() userId: string) {
    const [user, wallet] = await Promise.all([
      grpcCall(this.services.users.profile, { userId }),
      this.walletOrNull(userId),
    ]);
    return { user, wallet };
  }

  /** Null for the moment between signing up and the wallet being created. */
  private async walletOrNull(userId: string): Promise<WalletView | null> {
    try {
      return await grpcCall(this.services.wallets.getWallet, { userId });
    } catch (error) {
      if (isServiceError(error) && error.code === status.NOT_FOUND) return null;
      throw error;
    }
  }
}
