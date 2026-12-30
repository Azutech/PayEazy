import type { INestApplicationContext } from '@nestjs/common';

const LIMIT_MS = 10_000;

/**
 * Finishes work in progress when told to stop, but not for ever: BullMQ waits
 * on Redis to close, so without a limit an outage would keep the process alive.
 */
export function stopCleanly(app: INestApplicationContext): void {
  app.enableShutdownHooks();
  for (const signal of ['SIGTERM', 'SIGINT'] as const) {
    process.once(signal, () => {
      setTimeout(() => process.exit(1), LIMIT_MS).unref();
    });
  }
}
