import type { INestApplication } from '@nestjs/common';
import { env } from 'libs/common/env';
import { grpcOptions } from 'libs/common/grpc';
import { InternalAuthGuard } from 'libs/guards/internal-auth.guard';
import { RedisServer } from 'libs/common/redis';

/** gRPC for the dashboard and health checks, Redis for everything else. */
export async function listen(app: INestApplication): Promise<void> {
  // Before connecting: guards added to a connected microservice are ignored.
  app.useGlobalGuards(new InternalAuthGuard());
  app.connectMicroservice(grpcOptions('wallet', env('WALLETS_GRPC_BIND')), {
    inheritAppConfig: true,
  });
  app.connectMicroservice({ strategy: new RedisServer() });
  await app.init();
  await app.startAllMicroservices();
}
