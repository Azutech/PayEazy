import { status } from '@grpc/grpc-js';
import { Controller, Get } from '@nestjs/common';
import { failureOf, toRpcError } from 'libs/common/errors';
import { grpcCall } from 'libs/common/grpc';
import type { Dashboard } from 'libs/contracts/dashboard';
import type { WalletView } from 'libs/contracts/wallets';
import { UserId } from '../../auth/guards/auth.guard';
import { GrpcClients } from '../../../infrastructure/clients/clients.module';

@Controller('users/dashboard')
export class DashboardController {
  constructor(private readonly grpc: GrpcClients) {}

  @Get()
  async show(@UserId() userId: string): Promise<Dashboard> {
    const [user, wallet] = await Promise.all([
      grpcCall(this.grpc.users.profile, { userId }),
      this.walletOrNull(userId),
    ]);
    return { user, wallet };
  }

  private async walletOrNull(userId: string): Promise<WalletView | null> {
    try {
      return await grpcCall(this.grpc.wallets.getWallet, { userId });
    } catch (error) {
      if (failureOf(toRpcError(error)).code === status.NOT_FOUND) return null;
      throw error;
    }
  }
}
