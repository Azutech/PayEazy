import { randomUUID } from 'crypto';
import type {
  TransactionPage,
  TransactionView,
} from 'libs/contracts/transfers';
import { query } from './database';
import { WALLETS_DB } from './env';
import { PIN, useBank } from './bank';

describe('money', () => {
  const { api, bearer, customer, balance, transfer } = useBank();

  describe('transfers', () => {
    it('moves money and shows it to both sides', async () => {
      const ada = await customer('Ada', '1000.00');
      const bob = await customer('Bob');
      const sent = (
        await transfer(ada.accessToken, bob.accountNumber, '250.10').expect(201)
      ).body as TransactionView;
      expect(sent).toMatchObject({
        amount: '-250.10',
        balanceAfter: '749.90',
        counterpartyName: 'Bob Test',
      });
      const page = (
        await api().get('/api/transactions').set(bearer(bob.accessToken))
      ).body as TransactionPage;
      expect(page.items).toHaveLength(1);
      expect(page.items[0]).toMatchObject({
        amount: '250.10',
        balanceAfter: '250.10',
        counterpartyName: 'Ada Test',
        reference: sent.reference,
      });
    });

    it('charges once when the same request is sent 8 times at once', async () => {
      const ada = await customer('Ada', '1000.00');
      const bob = await customer('Bob');
      const key = randomUUID();
      const results = await Promise.all(
        Array.from({ length: 8 }, () =>
          transfer(ada.accessToken, bob.accountNumber, '100.00', { key }),
        ),
      );
      // The PIN counter caps parallel attempts at 5; the rest are told to wait.
      const ok = results.filter((r) => r.status === 201);
      expect(ok.length).toBeGreaterThan(0);
      const refs = ok.map((r) => (r.body as TransactionView).reference);
      expect(new Set(refs).size).toBe(1);
      expect(await balance(bob.accessToken)).toBe('100.00');
    });

    it('refuses a reused key with different details', async () => {
      const ada = await customer('Ada', '1000.00');
      const bob = await customer('Bob');
      const key = randomUUID();
      await transfer(ada.accessToken, bob.accountNumber, '1.00', {
        key,
      }).expect(201);
      await transfer(ada.accessToken, bob.accountNumber, '2.00', {
        key,
      }).expect(409);
    });

    it('never overdraws or loses money under crossing transfers', async () => {
      const people = await Promise.all([
        customer('Ada', '100.00'),
        customer('Bob', '100.00'),
      ]);
      const [ada, bob] = people;
      const results: number[] = [];
      for (let round = 0; round < 6; round++) {
        const batch = await Promise.all([
          transfer(ada.accessToken, bob.accountNumber, '60.00'),
          transfer(ada.accessToken, bob.accountNumber, '60.00'),
          transfer(bob.accessToken, ada.accountNumber, '60.00'),
          transfer(bob.accessToken, ada.accountNumber, '60.00'),
        ]);
        results.push(...batch.map((r) => r.status));
      }
      expect(new Set(results)).toEqual(new Set([201, 422]));
      const [a, b] = [
        Number(await balance(ada.accessToken)),
        Number(await balance(bob.accessToken)),
      ];
      expect(a + b).toBe(200);
      expect(Math.min(a, b)).toBeGreaterThanOrEqual(0);
    });

    it('refuses bad amounts, own account and unknown accounts', async () => {
      const ada = await customer('Ada', '10.00');
      const bob = await customer('Bob');
      for (const amount of ['0', '0.00', '-5', '1.001', '1e3', '', 5]) {
        await transfer(ada.accessToken, bob.accountNumber, amount).expect(400);
      }
      await transfer(ada.accessToken, ada.accountNumber, '1').expect(400);
      await transfer(ada.accessToken, '9999999999', '1').expect(404);
      await transfer(ada.accessToken, bob.accountNumber, '10.01').expect(422);
      expect(await balance(ada.accessToken)).toBe('10.00');
    });

    it('locks the PIN after 5 wrong tries', async () => {
      const ada = await customer('Ada', '10.00');
      const bob = await customer('Bob');
      const wrong = { pin: '0000' };
      for (let i = 0; i < 5; i++) {
        await transfer(ada.accessToken, bob.accountNumber, '1', wrong).expect(
          403,
        );
      }
      await transfer(ada.accessToken, bob.accountNumber, '1').expect(429);
      await api()
        .put('/api/wallet/pin')
        .set(bearer(ada.accessToken))
        .send({ pin: '1111', currentPin: PIN })
        .expect(429);
    });

    it('pages through transactions without gaps or repeats', async () => {
      const ada = await customer('Ada', '10.00');
      const bob = await customer('Bob');
      for (let i = 1; i <= 4; i++) {
        await transfer(ada.accessToken, bob.accountNumber, `${i}.00`).expect(
          201,
        );
      }
      const amounts: string[] = [];
      let cursor = '';
      do {
        const page = (
          await api()
            .get(`/api/transactions?limit=2${cursor && `&cursor=${cursor}`}`)
            .set(bearer(ada.accessToken))
            .expect(200)
        ).body as TransactionPage;
        amounts.push(...page.items.map((item) => item.amount));
        cursor = page.nextCursor;
      } while (cursor);
      expect(amounts).toEqual(['-4.00', '-3.00', '-2.00', '-1.00', '10.00']);
    });
  });

  describe('the ledger itself', () => {
    const sum = async (sql: string) =>
      Number((await query<{ n: string }>(WALLETS_DB, sql))[0].n);

    it('sums to zero and agrees with every balance', async () => {
      expect(await sum(`SELECT sum("amount") AS n FROM "LedgerEntry"`)).toBe(0);
      expect(
        await sum(
          `SELECT count(*) AS n FROM "Account" a WHERE a."balance" <> (SELECT coalesce(sum(e."amount"), 0) FROM "LedgerEntry" e WHERE e."accountId" = a."id")`,
        ),
      ).toBe(0);
    });

    it('cannot be edited, deleted from, unbalanced or overdrawn', async () => {
      const run = (sql: string) => query(WALLETS_DB, sql);
      await expect(
        run(`UPDATE "LedgerEntry" SET "amount" = 1`),
      ).rejects.toThrow(/append-only/);
      await expect(run(`DELETE FROM "LedgerTransaction"`)).rejects.toThrow();
      await expect(
        run(
          `INSERT INTO "LedgerEntry" ("transactionId","accountId","amount","balanceAfter","counterpartyName") SELECT "transactionId","accountId",5,5,'x' FROM "LedgerEntry" LIMIT 1`,
        ),
      ).rejects.toThrow(/does not balance/);
      await expect(
        run(`UPDATE "Account" SET "balance" = -1 WHERE NOT "isSystem"`),
      ).rejects.toThrow(/no_overdraft/);
    });
  });
});
