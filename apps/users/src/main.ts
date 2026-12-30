import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { env } from 'libs/common/env';
import { grpcOptions, InternalAuthGuard } from 'libs/common/grpc';
import { UsersModule } from './app.module';

async function bootstrap() {
  const url = env('USERS_GRPC_BIND');
  const app = await NestFactory.createMicroservice(
    UsersModule,
    grpcOptions('user', url),
  );
  app.useGlobalGuards(new InternalAuthGuard());
  app.enableShutdownHooks();
  await app.listen();
  new Logger('Users').log(`gRPC listening on ${url}`);
}

bootstrap().catch((error) => {
  new Logger('Users').error(error);
  process.exit(1);
});
