import { randomUUID } from 'crypto';
import { ClientGrpcProxy } from '@nestjs/microservices';
import Redis from 'ioredis';
import { env } from 'libs/common/env';
import { grpcOptions } from 'libs/common/grpc';
import type { WalletGrpcClient } from 'libs/contracts/dashboard';
import { transferMessages } from 'libs/contracts/transfers';
import { walletMessages } from 'libs/contracts/wallets';
import { firstValueFrom } from 'rxjs';
import { useBank } from './bank';

describe('between services', () => {
  const {
    api,
    balance,
    bearer,
    customer,
    dashboard,
    startWallets,
    startWalletsCopy,
    stopWallets,
    transfer,
    verifiedUser,
  } = useBank();

  it('refuses gRPC callers without the internal token', async () => {
    const client = new ClientGrpcProxy(
      grpcOptions('wallet', env('WALLETS_GRPC_URL')).options,
    );
    const service = client.getService<WalletGrpcClient>('WalletService');
    await expect(
      firstValueFrom(service.getWallet({ userId: randomUUID() })),
    ).rejects.toMatchObject({ details: 'Untrusted caller' });
    client.close();
  });

  it('handles each Redis request once when two copies are running', async () => {
    const copy = await startWalletsCopy('127.0.0.1:0');
    try {
      const ada = await customer('Ada', '10.00');
      const bob = await customer('Bob');
      const wrong = { pin: '0000' };
      // If both copies counted, the third wrong PIN would lock the wallet.
      for (let i = 0; i < 4; i++) {
        await transfer(ada.accessToken, bob.accountNumber, '1', wrong).expect(
          403,
        );
      }
      await transfer(ada.accessToken, bob.accountNumber, '1').expect(201);
      expect(await balance(ada.accessToken)).toBe('9.00');
    } finally {
      await copy.close();
    }
  });

  it('drops expired requests and checks what arrives over Redis', async () => {
    const redis = new Redis(env('REDIS_URL'));
    const listener = new Redis(env('REDIS_URL'));
    const replies: { id: string; err?: unknown }[] = [];
    listener.on('message', (_, text: string) =>
      replies.push(JSON.parse(text) as { id: string }),
    );
    const { pattern } = walletMessages.ping;
    const { pattern: transfers } = transferMessages.create;
    await listener.subscribe(`${pattern}.reply`, `${transfers}.reply`);
    const send = (channel: string, id: string, expiresAt?: number) =>
      redis.publish(
        channel,
        JSON.stringify({ pattern: channel, id, expiresAt, data: {} }),
      );
    await send(pattern, 'late', Date.now() - 1);
    await send(pattern, 'undated');
    await send(pattern, 'live', Date.now() + 5_000);
    await send(transfers, 'invalid', Date.now() + 5_000);
    await new Promise((resolve) => setTimeout(resolve, 500));
    expect(replies.map((reply) => reply.id).sort()).toEqual([
      'invalid',
      'live',
    ]);
    expect(replies.find((reply) => reply.id === 'invalid')?.err).toMatchObject({
      code: 3, // INVALID_ARGUMENT
    });
    redis.disconnect();
    listener.disconnect();
  });

  // Last: it takes the wallet service down and brings it back.
  it('keeps signing people up while the wallet service is down', async () => {
    await api().get('/api/health/ready').expect(200);
    await stopWallets();
    await api().get('/api/health/ready').expect(503);
    const user = await verifiedUser('Ada');
    await api()
      .get('/api/users/dashboard')
      .set(bearer(user.accessToken))
      .expect(503);
    await api().get('/api/wallet').set(bearer(user.accessToken)).expect(503);
    await startWallets();
    for (let i = 0; i < 60; i++) {
      const res = await api().get('/api/health/ready');
      if (res.status === 200) break;
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
    const { wallet } = await dashboard(user.accessToken);
    expect(wallet.holderName).toBe('Ada Test');
  });
});
