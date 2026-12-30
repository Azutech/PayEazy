// Starts everything for local development: npm run dev (Ctrl-C stops it all).
//   npm run dev:infra   only Postgres and Redis, to run services by hand
//
// Postgres data is kept in .data/ between runs. Anything whose URL in .env does
// not point at this machine is left alone: not started, and never migrated.
import 'dotenv/config';
import { execSync } from 'child_process';
import { existsSync } from 'fs';
import { join } from 'path';
import concurrently from 'concurrently';
import { env } from '../libs/common/env';

const LOCAL = ['localhost', '127.0.0.1'];
const databaseDir = join(process.cwd(), '.data', 'postgres');

type Stop = () => Promise<unknown>;

async function startPostgres(): Promise<Stop | null> {
  const urls = [env('USERS_DATABASE_URL'), env('WALLETS_DATABASE_URL')].map(
    (url) => new URL(url),
  );
  if (!urls.every((url) => LOCAL.includes(url.hostname))) {
    console.log('Databases are remote: not starting Postgres or migrating.');
    return null;
  }
  const { default: EmbeddedPostgres } = await import('embedded-postgres');
  const port = Number(urls[0].port || 5432);
  const postgres = new EmbeddedPostgres({
    databaseDir,
    port,
    user: 'postgres',
    password: 'postgres',
    persistent: true,
    onLog: () => undefined,
  });
  if (!existsSync(join(databaseDir, 'PG_VERSION'))) await postgres.initialise();
  await postgres.start();

  const client = postgres.getPgClient();
  await client.connect();
  const { rows } = await client.query<{ datname: string }>(
    'SELECT datname FROM pg_database',
  );
  await client.end();
  for (const name of urls.map((url) => url.pathname.slice(1))) {
    if (!rows.some((row) => row.datname === name)) {
      await postgres.createDatabase(name);
    }
  }
  execSync('npm run -s db:deploy', { stdio: ['ignore', 'ignore', 'inherit'] });
  console.log(`Postgres ready on localhost:${port}, migrations applied`);
  return () => postgres.stop();
}

/** Uses REDIS_URL if there is one, else starts a throwaway Redis. */
async function startRedis(): Promise<Stop | null> {
  if (process.env.REDIS_URL) {
    console.log(`Using Redis at ${new URL(process.env.REDIS_URL).host}`);
    return null;
  }
  const { RedisMemoryServer } = await import('redis-memory-server');
  console.log(
    'REDIS_URL is empty: starting a local Redis (the first run takes about a minute)',
  );
  const redis = new RedisMemoryServer({ instance: { port: 6399 } });
  process.env.REDIS_URL = `redis://localhost:${await redis.getPort()}`;
  console.log(`Redis ready: REDIS_URL=${process.env.REDIS_URL}`);
  return () => redis.stop();
}

async function main() {
  const stops: (Stop | null)[] = [];
  try {
    // Installing any package deletes the generated database clients.
    execSync('npm run -s db:generate', { stdio: 'ignore' });
    stops.push(await startPostgres());
    stops.push(await startRedis());
    if (process.argv.includes('--infra')) {
      await new Promise((resolve) => process.once('SIGINT', resolve));
    } else {
      const { result } = concurrently(
        ['wallets', 'users', 'apigateway'].map((name) => ({
          name,
          command: `nest start ${name} --watch --preserveWatchOutput`,
        })),
        {
          killOthersOn: ['failure'],
          prefixColors: ['green', 'cyan', 'yellow'],
        },
      );
      await result.catch(() => undefined); // Ctrl-C also lands here
    }
  } finally {
    await Promise.all(stops.map(async (stop) => stop?.()));
  }
}

main().then(
  () => process.exit(0),
  (error) => {
    console.error(error);
    process.exit(1);
  },
);
