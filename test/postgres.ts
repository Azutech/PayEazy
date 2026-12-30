import { mkdtempSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';

export const TEST_DB_PORT = 55433;
export const testDb = (name: string) =>
  `postgresql://postgres:postgres@127.0.0.1:${TEST_DB_PORT}/${name}`;

/** A real Postgres in a temp folder: row locks and triggers must be genuine. */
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
  (globalThis as Record<string, unknown>).__postgres = postgres;
}
