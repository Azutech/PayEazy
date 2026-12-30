# Wallet Bank

A small retail bank backend: sign-up, sign-in, naira wallets and transfers between customers.

```
browser ── HTTP ──> apigateway ── gRPC: auth, dashboard ──> users ────> users database
                        │  └───── gRPC: dashboard ────────> wallets ──> wallets database
                        └──────── Redis: everything else ─────^
                                    users ── Redis: create wallet ──^

wallets ── queue: live ──> apigateway ── WebSocket ──> browser
wallets ── queue: mail ──> users ── SMTP ──> inbox
```

| Service | Owns | Calls |
| --- | --- | --- |
| `apigateway` | HTTP, WebSockets, access-token checks, rate limits | users, wallets |
| `users` | Accounts, passwords, email verification, sessions, sending mail | wallets, through its outbox |
| `wallets` | Wallets, transaction PINs, transfers, the ledger | nothing |

No service reads another's database.

## Where things are

```
apps/<service>/src/
  main.ts                 starts the service
  app.setup.ts            settings shared with the tests, where needed
  app.module.ts           lists the features
  modules/<feature>/
    <feature>.module.ts   wires the feature together
    controllers/          receive requests or messages, and check them
    services/             business rules
    repositories/         database queries, and nothing else
    mappers/              only where needed
  infrastructure/         database, clients of other services
  common/                 helpers shared by this service's features

libs/contracts/           what services say to each other: Zod schemas,
                          message names, gRPC .proto files
libs/queues/              BullMQ: queue names, connection, retry settings
libs/notifications/
  publisher/              how a service asks for a notification
  mail/                   email worker, SMTP, templates (runs in users)
  live/                   WebSocket worker and gateway (runs in apigateway)
libs/guards/              customer sign-in, and trust between services
libs/common/              transports, errors, environment
prisma/<service>/         schema, migrations and Prisma settings
docker/                   image and local stack
scripts/, test/           development commands, end-to-end tests
```

Only repositories may query the database; `npm run lint` fails otherwise, or if `libs/` imports from `apps/`. The gateway has no database, so its features have no service or repository.

To add a wallet call: define it in `libs/contracts`, handle it in `apps/wallets` with `@MessagePattern`, and send it from the gateway with `redisCall`. The schema checks it at both ends.

## Run it

```bash
npm install
cp .env.example .env    # then fill in JWT_SECRET and INTERNAL_SERVICE_TOKEN
npm run dev
```

That starts Postgres, applies migrations, and runs all three services, restarting them as you edit. It also starts Redis if `REDIS_URL` is empty; the first time, that takes about a minute. It never starts or migrates a database that is not on your machine.

To run one service on its own, use `npm run dev:infra` and then, for example, `npm run start:users`. Set `REDIS_URL` in `.env` first (it prints the value). Or run everything in Docker with `npm run docker:up`.

Mail is printed in the `users` log until you set `SMTP_HOST`. Once you do, it is really sent, so sign up with addresses you own.
To give an account test money (needs `ALLOW_TEST_FUNDING=true` and `REDIS_URL` set):

```bash
npm run fund -- 3012345678 50000.00
```

## Redis

Nest's Redis transport is pub/sub, so [libs/common/redis.ts](libs/common/redis.ts) adds what transfers need: one running copy of `wallets` claims each request, and requests older than 5 seconds are dropped. Messages are not stored. If `wallets` is down, callers get a 503 and can retry with the same `Idempotency-Key`; new wallets are retried by the outbox.

Anyone who can connect to Redis can send wallet requests and read PINs in transit. Give it a password, use `rediss://` off your own machine, and give each environment its own `REDIS_NAMESPACE`.

## Notifications

Both kinds go through [BullMQ](https://docs.bullmq.io), so a slow mail server or a restart does not hold up or fail a transfer.

| Queue | Worked by | Jobs |
| --- | --- | --- |
| `mail` | `users` | verification codes, transaction alerts |
| `live` | `apigateway` | transaction events for open sockets |

To add a notification: define its job in `libs/notifications/notification.jobs.ts`, add a method to the publisher, and handle it in the `mail` or `live` processor.

A failed job is tried 10 times over about 40 minutes, then kept for 7 days. An email can arrive twice if a worker stops just after sending it. A notification is lost if `wallets` stops in the instant between saving a transfer and queueing it; the transfer itself is safe and in the customer's history.

To listen from a browser, with `socket.io-client`:

```js
const socket = io('http://localhost:40041', {
  transports: ['websocket'],
  auth: (send) => send({ token: currentAccessToken() }),
});
socket.on('transaction', ({ amount, currency, counterpartyName }) => {});
```

`amount` is negative for money sent. The socket closes when its access token expires, and the client reconnects by itself, so `currentAccessToken` must return a fresh one. Events missed while offline are not replayed: load `/api/transactions` after connecting.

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
