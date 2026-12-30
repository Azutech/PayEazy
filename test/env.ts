// Runs before each test file, because the apps read these when imported.
// First: loaded after other Nest packages, core silently omits WebSockets.
import '@nestjs/core';
import { TEST_REDIS_PORT, testDb } from './servers';

// Files run in parallel, so each gets its own databases, ports and
// Redis namespace.
const port = 39000 + Number(process.env.JEST_WORKER_ID ?? 1) * 10;
process.env.TEST_RUN ??= `${process.pid}_${Date.now()}`;
export const USERS_DB = `users_${process.env.TEST_RUN}`;
export const WALLETS_DB = `wallets_${process.env.TEST_RUN}`;

Object.assign(process.env, {
  USERS_DATABASE_URL: testDb(USERS_DB),
  WALLETS_DATABASE_URL: testDb(WALLETS_DB),
  APIGATEWAY_PORT: '0',
  USERS_GRPC_BIND: `127.0.0.1:${port + 1}`,
  USERS_GRPC_URL: `127.0.0.1:${port + 1}`,
  WALLETS_GRPC_BIND: `127.0.0.1:${port + 2}`,
  WALLETS_GRPC_URL: `127.0.0.1:${port + 2}`,
  REDIS_URL: `redis://127.0.0.1:${TEST_REDIS_PORT}`,
  REDIS_NAMESPACE: process.env.TEST_RUN,
  JWT_SECRET: 'e2e-jwt-secret-'.repeat(3),
  INTERNAL_SERVICE_TOKEN: 'e2e-internal-token-'.repeat(2),
  ALLOW_TEST_FUNDING: 'true',
  SMTP_HOST: '', // never the real mail server
});
