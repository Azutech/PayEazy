# Wallet Bank

A small retail bank backend: sign-up, sign-in, naira wallets and transfers between customers.

```
browser ── HTTP ──> apigateway ── gRPC: auth, dashboard ──> users ────> users database
                        │  └───── gRPC: dashboard ────────> wallets ──> wallets database
                        └──────── Redis: everything else ─────^
                                    users ── Redis: create wallet ──^
```

| Service | Owns | Calls |
| --- | --- | --- |
| `apigateway` | HTTP, access-token checks, rate limits | users, wallets |
| `users` | Accounts, passwords, email verification, sessions | wallets, through its outbox |
| `wallets` | Wallets, transaction PINs, transfers, the ledger | nothing |

No service reads another's database.

## Where things are

```
apps/<service>/src/<feature>/   controller, service and module of one feature
libs/contracts/                 what services say to each other: Zod schemas,
                                Redis message names, gRPC .proto files
libs/common/                    transports, errors, environment
```

To add a wallet call: define it in `libs/contracts`, handle it in `apps/wallets` with `@MessagePattern`, and send it from the gateway with `redisCall`. The schema checks it at both ends.

## Run it

```bash
npm install
cp .env.example .env    # then fill in JWT_SECRET and INTERNAL_SERVICE_TOKEN
npm run dev
```

That starts Postgres, applies migrations, and runs all three services, restarting them as you edit. It also starts Redis if `REDIS_URL` is empty; the first time, that takes about a minute. It never starts or migrates a database that is not on your machine.

To run one service on its own, use `npm run dev:infra` and then, for example, `npm run start:users`. Set `REDIS_URL` in `.env` first (it prints the value). Or run everything in Docker with `docker compose up --build`.

Verification codes are printed in the `users` log until you set `SMTP_URL`.
To give an account test money (needs `ALLOW_TEST_FUNDING=true` and `REDIS_URL` set):

```bash
npm run fund -- 3012345678 50000.00
```

## Redis

Nest's Redis transport is pub/sub, so [libs/common/redis.ts](libs/common/redis.ts) adds what transfers need: one running copy of `wallets` claims each request, and requests older than 5 seconds are dropped. Messages are not stored. If `wallets` is down, callers get a 503 and can retry with the same `Idempotency-Key`; new wallets are retried by the outbox.

Anyone who can connect to Redis can send wallet requests and read PINs in transit. Give it a password, use `rediss://` off your own machine, and give each environment its own `REDIS_NAMESPACE`.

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
npm run test:e2e    # all three services against a temporary Postgres and Redis
```

## Not built yet

Deposits and withdrawals through a payment provider, KYC checks and limits, forgotten password or PIN, and ETH transfers. Rate limits are counted per gateway process, so use a shared store before running more than one.
