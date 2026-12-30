import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { grpcCall, HealthClient } from 'libs/common/grpc';
import { redisCall } from 'libs/common/redis';
import { walletMessages } from 'libs/contracts/wallets';
import { Public } from '../../auth/guards/auth.guard';
import {
  GrpcClients,
  WalletsRedis,
} from '../../../infrastructure/clients/clients.module';

@Public()
@SkipThrottle()
@Controller('health')
export class GatewayHealthController {
  constructor(
    private readonly grpc: GrpcClients,
    private readonly redis: WalletsRedis,
  ) {}

  @Get('live')
  live() {
    return { status: 'up' };
  }

  @Get('ready')
  async ready() {
    const { users, wallets } = this.grpc.health;
    const [usersUp, walletsUp, redisUp] = await Promise.all([
      this.isServing(users),
      this.isServing(wallets),
      redisCall(this.redis.client, walletMessages.ping, {}).then(
        () => true,
        () => false,
      ),
    ]);
    const body = { users: usersUp, wallets: walletsUp, redis: redisUp };
    if (!usersUp || !walletsUp || !redisUp) {
      throw new ServiceUnavailableException(body);
    }
    return body;
  }

  private async isServing(client: HealthClient): Promise<boolean> {
    try {
      return (await grpcCall(client.check, {})).status === 'SERVING';
    } catch {
      return false;
    }
  }
}
