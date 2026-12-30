import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { env } from 'libs/common/env';
import { grpcOptions, InternalAuthGuard } from 'libs/common/grpc';
import { WalletsModule } from './app.module';

async function bootstrap() {
  const url = env('WALLETS_GRPC_BIND');
  const app = await NestFactory.createMicroservice(
    WalletsModule,
    grpcOptions('wallet', url),
  );
  app.useGlobalGuards(new InternalAuthGuard());
  app.enableShutdownHooks();
  await app.listen();
  new Logger('Wallets').log(`gRPC listening on ${url}`);
}

bootstrap().catch((error) => {
  new Logger('Wallets').error(error);
  process.exit(1);
});
