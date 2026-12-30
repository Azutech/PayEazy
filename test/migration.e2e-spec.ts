import { migrationSql, query } from './database';

/** The split migration must carry over people who signed up before it. */
describe('users migration on existing data', () => {
  type Row = { id: string; email: string; phone: string; verified: boolean };
  let users: Map<string, Row>;

  beforeAll(async () => {
    const db = 'users_legacy';
    await query('postgres', `CREATE DATABASE ${db}`);
    const steps = migrationSql('users');
    for (const sql of steps.slice(0, -1)) await query(db, sql);
    await query(
      db,
      `INSERT INTO "User" ("id","email","password","phoneNumber","isActive","status","createdAt","firstName") VALUES
       ('active','Ada@Example.test','x','0803 111 1111',true,'active','2026-01-01','Ada'),
       ('pending','bob@example.test','x','+2348032222222',false,NULL,'2026-01-02',NULL),
       ('off','off@example.test','x','08033333333',false,'inactive','2026-01-03',NULL),
       ('dupe','ada@example.TEST','x','08031111111',true,'active','2026-01-04',NULL),
       ('clash','c@example.test','x','08032222222',true,'active','2026-01-05',NULL),
       ('bad','d@example.test','x','abc',true,'active','2026-01-06',NULL)`,
    );
    await query(
      db,
      `INSERT INTO "Wallets" ("id","userId") VALUES ('w1','active')`,
    );
    await query(db, steps[steps.length - 1]);
    const rows = await query<Row>(
      db,
      `SELECT "id","email","phoneNumber" AS phone,"emailVerifiedAt" IS NOT NULL AS verified FROM "User"`,
    );
    users = new Map(rows.map((row) => [row.id, row]));
  });

  it('normalizes emails and phones, oldest account first', () => {
    expect(users.get('active')).toMatchObject({
      email: 'ada@example.test',
      phone: '+2348031111111',
    });
    expect(users.get('dupe')).toMatchObject({
      email: 'ada@example.TEST',
      phone: '08031111111',
    });
    expect(users.get('clash')?.phone).toBe('08032222222');
    expect(users.get('bad')?.phone).toBe('abc');
  });

  it('treats activated and deactivated users as verified, pending ones not', () => {
    expect(users.get('active')?.verified).toBe(true);
    expect(users.get('off')?.verified).toBe(true);
    expect(users.get('pending')?.verified).toBe(false);
  });

  it('queues a wallet for everyone and keeps the old wallet tables', async () => {
    const [{ events, wallets }] = await query<{
      events: number;
      wallets: number;
    }>(
      'users_legacy',
      `SELECT (SELECT count(*)::int FROM "OutboxEvent") AS events, (SELECT count(*)::int FROM "Wallets") AS wallets`,
    );
    expect({ events, wallets }).toEqual({ events: 6, wallets: 1 });
  });
});
