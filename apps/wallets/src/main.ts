import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { stopCleanly } from 'libs/common/shutdown';
import { AppModule } from './app.module';
import { listen } from './app.setup';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  stopCleanly(app);
  await listen(app);
  new Logger('Wallets').log('Listening on gRPC and Redis');
}

bootstrap().catch((error) => {
  new Logger('Wallets').error(error);
  process.exit(1);
});
