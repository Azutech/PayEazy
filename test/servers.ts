import { mkdtempSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';

export const TEST_DB_PORT = 25433;
export const TEST_REDIS_PORT = 26399;
export const testDb = (name: string) =>
  `postgresql://postgres:postgres@127.0.0.1:${TEST_DB_PORT}/${name}`;

/** Real, temporary Postgres and Redis: locks, triggers and claims must be genuine. */
export default async function start() {
  const { default: EmbeddedPostgres } = await import('embedded-postgres');
  const postgres = new EmbeddedPostgres({
    databaseDir: join(mkdtempSync(join(tmpdir(), 'wallet-bank-')), 'data'),
    port: TEST_DB_PORT,
    user: 'postgres',
    password: 'postgres',
    persistent: false,
    onLog: () => undefined,
  });
  await postgres.initialise();
  await postgres.start();
  const { RedisMemoryServer } = await import('redis-memory-server');
  const redis = new RedisMemoryServer({ instance: { port: TEST_REDIS_PORT } });
  await redis.ensureInstance();
  Object.assign(globalThis, { __servers: [postgres, redis] });
}
