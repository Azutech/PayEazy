import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { HealthClient } from 'libs/common/contracts';
import { grpcCall } from 'libs/common/grpc';
import { Public } from '../common/auth.guard';
import { Services } from '../common/clients';

@Public()
@SkipThrottle()
@Controller('health')
export class GatewayHealthController {
  constructor(private readonly services: Services) {}

  @Get('live')
  live() {
    return { status: 'up' };
  }

  @Get('ready')
  async ready() {
    const { users, wallets } = this.services.health;
    const [usersUp, walletsUp] = await Promise.all([
      this.isServing(users),
      this.isServing(wallets),
    ]);
    const body = { users: usersUp, wallets: walletsUp };
    if (!usersUp || !walletsUp) throw new ServiceUnavailableException(body);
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
