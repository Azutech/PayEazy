import { execFileSync } from 'child_process';
import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';
import { Client } from 'pg';
import { testDb } from './servers';

export async function query<T extends object>(
  database: string,
  sql: string,
  values: unknown[] = [],
): Promise<T[]> {
  const client = new Client({ connectionString: testDb(database) });
  await client.connect();
  try {
    return (await client.query<T>(sql, values)).rows;
  } finally {
    await client.end();
  }
}

/** Applies migrations the way a deployment does. */
export async function migrated(name: string, service: 'users' | 'wallets') {
  await query('postgres', `CREATE DATABASE "${name}"`);
  execFileSync(
    'npx',
    [
      'prisma',
      'migrate',
      'deploy',
      '--config',
      `prisma/${service}/prisma.config.ts`,
    ],
    {
      env: {
        ...process.env,
        [`${service.toUpperCase()}_DATABASE_URL`]: testDb(name),
      },
      stdio: 'pipe',
    },
  );
}

export function migrationSql(service: 'users' | 'wallets'): string[] {
  const root = join('prisma', service, 'migrations');
  return readdirSync(root)
    .filter((name) => /^\d/.test(name))
    .sort()
    .map((name) => readFileSync(join(root, name, 'migration.sql'), 'utf8'));
}
