import type { INestApplication } from '@nestjs/common';
import { SocketAdapter } from './infrastructure/websocket/socket.adapter';

/** Settings the tests need as well as main.ts. */
export function configure(app: INestApplication): void {
  // Browsers on these origins only. Unset means no cross-origin access.
  const origin = process.env.CORS_ORIGINS?.split(',') ?? false;
  app.setGlobalPrefix('api');
  app.enableCors({ origin });
  app.useWebSocketAdapter(new SocketAdapter(app, origin));
}
