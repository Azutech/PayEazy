# Wallet Bank

A small retail bank backend: sign-up, sign-in, naira wallets and transfers between customers.

```
browser ── HTTP ──> apigateway ── gRPC ──> users ────> users database
                        │                    │ outbox
                        └────── gRPC ──> wallets ──> wallets database
```

| Service | Owns | Talks to |
| --- | --- | --- |
| `apigateway` | HTTP, access-token checks, input validation, rate limits | users, wallets |
| `users` | Accounts, passwords, email verification, sessions | wallets, through its outbox |
| `wallets` | Wallets, transaction PINs, the ledger | nothing |

No service reads another's database. gRPC contracts are in [libs/proto](libs/proto).

## Run it

With Docker:

```bash
cp .env.example .env   # then fill in JWT_SECRET and INTERNAL_SERVICE_TOKEN
docker compose up --build
```

Without Docker, fill in the same two values in `.env`, then:

```bash
npm install
npm run dev:db          # local Postgres; leave it running, use new terminals below
npm run db:deploy
npm run start:wallets   # each in its own terminal
npm run start:users
npm run start:gateway
```

Verification codes are printed in the `users` log until you set `SMTP_URL`.
To give an account test money (needs `ALLOW_TEST_FUNDING=true`):

```bash
npm run fund -- 3012345678 50000.00
```

## API

Everything is under `/api`. Routes marked * need `Authorization: Bearer <accessToken>`.

| Route | Body or query |
| --- | --- |
| `POST /users/register` | `firstName, lastName, email, phoneNumber, password` |
| `POST /users/verification` | `email, code` |
| `POST /users/resend-verification` | `email` |
| `POST /users/login` | `email, password` |
| `POST /users/refresh`, `/users/logout` | `refreshToken` |
| `GET /users/dashboard` * | |
| `GET /wallet` * | |
| `PUT /wallet/pin` * | `pin`, plus `currentPin` when changing it |
| `GET /accounts/:accountNumber` * | name enquiry |
| `POST /transfers` * | `toAccountNumber, amount, pin, narration?` and an `Idempotency-Key` header |
| `GET /transactions` * | `currency?, limit?, cursor?` |
| `GET /health/live`, `/health/ready` | |

Amounts are strings (`"1500.00"`). Send the same `Idempotency-Key` when you retry a transfer: it goes through once.

## How the ledger works

Every movement writes two entries that sum to zero, in one database transaction, with both accounts locked. Postgres itself refuses entries that do not balance, edits to past entries, and overdrawn customer accounts.

## Upgrading a database from before the split

`npm run db:deploy` runs a migration on the existing users database. It drops the `Tokens` table (expired codes), puts emails and phone numbers into one format, and queues a wallet for every existing user. The old `Wallets` and `Account` tables stay in place, unused; their balances are not carried over. Back up first.

If two old accounts differ only by email case or phone format, the oldest gets the clean value and the other is left alone. The other one cannot sign in if its email has capitals, so check for those by hand.

## Tests

```bash
npm test            # unit
npm run test:e2e    # all three services against a temporary Postgres
```

## Not built yet

Deposits and withdrawals through a payment provider, KYC checks and limits, forgotten password or PIN, and ETH transfers. Rate limits are counted per gateway process, so use a shared store before running more than one.
