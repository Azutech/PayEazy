// Local Postgres without Docker: npm run dev:db (Ctrl-C to stop).
// Data is kept in .data/ between runs. For development only.
import { existsSync } from 'fs';
import { join } from 'path';

const PORT = 5433;
const databaseDir = join(process.cwd(), '.data', 'postgres');

async function main() {
  const { default: EmbeddedPostgres } = await import('embedded-postgres');
  const postgres = new EmbeddedPostgres({
    databaseDir,
    port: PORT,
    user: 'postgres',
    password: 'postgres',
    persistent: true,
    onLog: () => undefined,
  });
  const isNew = !existsSync(join(databaseDir, 'PG_VERSION'));
  if (isNew) await postgres.initialise();
  await postgres.start();

  const client = postgres.getPgClient();
  await client.connect();
  const { rows } = await client.query<{ datname: string }>(
    'SELECT datname FROM pg_database',
  );
  await client.end();
  for (const name of ['users', 'wallets']) {
    if (!rows.some((row) => row.datname === name)) {
      await postgres.createDatabase(name);
    }
  }
  console.log(`Postgres ready on localhost:${PORT} (users, wallets)`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
