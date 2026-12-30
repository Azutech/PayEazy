// First: loaded after other Nest packages, core silently omits WebSockets.
import '@nestjs/core';
import { randomUUID } from 'crypto';
import type { Server } from 'http';
import type { INestApplication, INestMicroservice } from '@nestjs/common';
import { ClientRedis } from '@nestjs/microservices';
import { Test } from '@nestjs/testing';
import { ThrottlerStorage } from '@nestjs/throttler';
import { AppModule } from 'apps/apigateway/src/app.module';
import { configure } from 'apps/apigateway/src/configure';
import { UsersModule } from 'apps/users/src/app.module';
import { type Mail, Mailer } from 'apps/users/src/mail/mailer';
import { AppModule as WalletsModule } from 'apps/wallets/src/app.module';
import { listen } from 'apps/wallets/src/listen';
import { grpcOptions, InternalAuthGuard } from 'libs/common/grpc';
import { redisCall, redisClient } from 'libs/common/redis';
import type { Session } from 'libs/contracts/auth';
import type { Dashboard } from 'libs/contracts/dashboard';
import { transferMessages } from 'libs/contracts/transfers';
import request from 'supertest';
import { migrated } from './database';
import { USERS_DB, WALLETS_DB } from './env';

export const PASSWORD = 'Str0ng!Passw0rd';
export const PIN = '4821';

/** Waits for something that happens in the background. */
export async function eventually<T>(
  check: () => T | undefined | false,
): Promise<T> {
  for (let i = 0; i < 200; i++) {
    const found = check();
    if (found) return found;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error('Waited 10 seconds for something that never happened');
}

/** Starts all three services, on their own databases and ports, for one file. */
export function useBank() {
  let gateway: INestApplication<Server>;
  let users: INestMicroservice;
  let wallets: INestApplication;
  let redis: ClientRedis;
  const mails: Mail[] = [];
  let mailFailures = 0;
  let phone = 8030000000;

  const startWalletsCopy = async (bind = process.env.WALLETS_GRPC_BIND) => {
    const module = await Test.createTestingModule({
      imports: [WalletsModule],
    }).compile();
    const app = module.createNestApplication();
    const original = process.env.WALLETS_GRPC_BIND;
    process.env.WALLETS_GRPC_BIND = bind;
    await listen(app).finally(() => {
      process.env.WALLETS_GRPC_BIND = original;
    });
    return app;
  };

  const startWallets = async () => {
    wallets = await startWalletsCopy();
  };

  beforeAll(async () => {
    await Promise.all([
      migrated(USERS_DB, 'users'),
      migrated(WALLETS_DB, 'wallets'),
    ]);

    await startWallets();
    const usersModule = await Test.createTestingModule({
      imports: [UsersModule],
    })
      .overrideProvider(Mailer)
      .useValue({
        send: (mail: Mail) => {
          if (mailFailures-- > 0) return Promise.reject(new Error('Mail down'));
          mails.push(mail);
          return Promise.resolve();
        },
      })
      .compile();
    users = usersModule.createNestMicroservice(
      grpcOptions('user', process.env.USERS_GRPC_BIND!),
    );
    users.useGlobalGuards(new InternalAuthGuard());
    await users.listen();

    gateway = await startGateway();
    redis = new ClientRedis(redisClient().options!);
  }, 90_000);

  const startGateway = async () => {
    const gatewayModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      // These tests call far faster than the limits allow.
      .overrideProvider(ThrottlerStorage)
      .useValue({
        increment: () =>
          Promise.resolve({
            totalHits: 1,
            timeToExpire: 1,
            isBlocked: false,
            timeToBlockExpire: 0,
          }),
      })
      .compile();
    const app = gatewayModule.createNestApplication<INestApplication<Server>>();
    configure(app);
    await app.listen(0, '127.0.0.1');
    return app;
  };

  afterAll(async () => {
    await redis?.close();
    await gateway?.close();
    await users?.close();
    await wallets?.close();
  });

  const api = () => request(gateway.getHttpServer());
  const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

  const signUp = async (name: string) => {
    const email = `${name.toLowerCase()}-${randomUUID().slice(0, 8)}@example.test`;
    const phoneNumber = `0${phone++}`;
    await api()
      .post('/api/users/register')
      .send({
        firstName: name,
        lastName: 'Test',
        email,
        phoneNumber,
        password: PASSWORD,
      })
      .expect(201);
    return { email, phoneNumber };
  };

  const mailTo = (email: string, subject: string) =>
    eventually(() =>
      mails.find((m) => m.to === email && m.subject.includes(subject)),
    );

  const codeFor = async (email: string) =>
    /\d{6}/.exec((await mailTo(email, 'verification code')).text)![0];

  const login = async (email: string, password = PASSWORD) =>
    api().post('/api/users/login').send({ email, password });

  const verifiedUser = async (name: string) => {
    const { email, phoneNumber } = await signUp(name);
    await api()
      .post('/api/users/verification')
      .send({ email, code: await codeFor(email) })
      .expect(200);
    const session = (await login(email)).body as Session;
    return { email, phoneNumber, ...session };
  };

  const dashboard = async (token: string) => {
    for (let i = 0; i < 50; i++) {
      const res = await api()
        .get('/api/users/dashboard')
        .set(bearer(token))
        .expect(200);
      const body = res.body as Dashboard;
      if (body.wallet) return { user: body.user, wallet: body.wallet };
      await new Promise((resolve) => setTimeout(resolve, 200));
    }
    throw new Error('Wallet was never provisioned');
  };

  const customer = async (name: string, funds?: string) => {
    const user = await verifiedUser(name);
    const { wallet } = await dashboard(user.accessToken);
    const { accountNumber } = wallet.accounts[0];
    if (funds) {
      await redisCall(redis, transferMessages.fundTestAccount, {
        accountNumber,
        amount: funds,
        idempotencyKey: randomUUID(),
      });
      await api()
        .put('/api/wallet/pin')
        .set(bearer(user.accessToken))
        .send({ pin: PIN })
        .expect(200);
    }
    return { ...user, accountNumber };
  };

  const balance = async (token: string) =>
    (await dashboard(token)).wallet.accounts[0].balance;

  const transfer = (
    token: string,
    toAccountNumber: string,
    amount: unknown,
    { key = randomUUID() as string, pin = PIN } = {},
  ) =>
    api()
      .post('/api/transfers')
      .set(bearer(token))
      .set('Idempotency-Key', key)
      .send({ toAccountNumber, amount, pin, narration: 'Lunch' });

  const stopWallets = () => wallets.close();

  return {
    api,
    bearer,
    signUp,
    login,
    verifiedUser,
    dashboard,
    customer,
    balance,
    transfer,
    startWallets,
    codeFor,
    mails,
    mailTo,
    failMail: (times: number) => {
      mailFailures = times;
    },
    gateway: () => gateway,
    startGateway,
    stopWallets,
    redis: () => redis,
    startWalletsCopy,
  };
}
