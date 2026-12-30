import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import helmet from 'helmet';
import { env } from 'libs/common/env';
import { stopCleanly } from 'libs/common/shutdown';
import { AppModule } from './app.module';
import { configure } from './configure';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  configure(app);
  app.use(helmet());
  // How many proxies sit in front, so rate limits see the real client address.
  app.set('trust proxy', Number(process.env.TRUST_PROXY_HOPS ?? 0));
  stopCleanly(app);
  const port = env('APIGATEWAY_PORT');
  await app.listen(port);
  new Logger('Gateway').log(`HTTP listening on ${port}`);
}

bootstrap().catch((error) => {
  new Logger('Gateway').error(error);
  process.exit(1);
});
