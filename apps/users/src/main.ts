import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { env } from 'libs/common/env';
import { grpcOptions } from 'libs/common/grpc';
import { InternalAuthGuard } from 'libs/guards/internal-auth.guard';
import { stopCleanly } from 'libs/common/shutdown';
import { AppModule } from './app.module';

async function bootstrap() {
  const url = env('USERS_GRPC_BIND');
  const app = await NestFactory.createMicroservice(
    AppModule,
    grpcOptions('user', url),
  );
  app.useGlobalGuards(new InternalAuthGuard());
  stopCleanly(app);
  await app.listen();
  new Logger('Users').log(`gRPC listening on ${url}`);
}

bootstrap().catch((error) => {
  new Logger('Users').error(error);
  process.exit(1);
});
