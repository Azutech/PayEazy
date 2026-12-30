import type { AddressInfo } from 'net';
import { JwtService } from '@nestjs/jwt';
import { env } from 'libs/common/env';
import { JWT_AUDIENCE, JWT_ISSUER } from 'libs/common/jwt';
import type { TransactionView } from 'libs/contracts/transfers';
import { io, type Socket } from 'socket.io-client';
import { eventually, useBank } from './bank';

describe('notifications', () => {
  const {
    api,
    customer,
    failMail,
    gateway,
    mails,
    mailTo,
    signUp,
    startGateway,
    transfer,
  } = useBank();
  const sockets: Socket[] = [];

  /** Every transaction event the socket hears, once it is connected. */
  const listen = async (token: string, app = gateway()) => {
    const { port } = app.getHttpServer().address() as AddressInfo;
    const socket = io(`http://127.0.0.1:${port}`, {
      transports: ['websocket'],
      auth: { token },
      reconnection: false,
    });
    sockets.push(socket);
    const events: TransactionView[] = [];
    socket.on('transaction', (event: TransactionView) => events.push(event));
    await new Promise<void>((resolve, reject) => {
      socket.on('connect', resolve);
      socket.on('connect_error', reject);
    });
    return { socket, events };
  };

  afterEach(() => {
    sockets.splice(0).forEach((socket) => socket.disconnect());
  });

  it('refuses sockets without a valid token', async () => {
    await expect(listen('')).rejects.toThrow('Sign in first');
    const forged = new JwtService({ secret: 'x'.repeat(40) }).sign(
      { sub: 'someone' },
      { issuer: JWT_ISSUER, audience: JWT_AUDIENCE, expiresIn: 60 },
    );
    await expect(listen(forged)).rejects.toThrow('Sign in first');
  });

  it('closes a socket when its token expires', async () => {
    const token = new JwtService({ secret: env('JWT_SECRET') }).sign(
      { sub: 'someone' },
      { issuer: JWT_ISSUER, audience: JWT_AUDIENCE, expiresIn: 2 },
    );
    const { socket } = await listen(token);
    expect(socket.connected).toBe(true);
    await eventually(() => !socket.connected);
  });

  it('tells both sides of a transfer, on any gateway copy, and nobody else', async () => {
    const copy = await startGateway();
    try {
      const ada = await customer('Ada', '5000.00');
      const bob = await customer('Bob');
      const eve = await customer('Eve');
      const [adaLive, bobLive, eveLive] = await Promise.all([
        listen(ada.accessToken),
        listen(bob.accessToken, copy),
        listen(eve.accessToken),
      ]);
      const key = 'same-transfer-twice';
      for (let i = 0; i < 2; i++) {
        await transfer(ada.accessToken, bob.accountNumber, '1500', {
          key,
        }).expect(201);
      }
      await eventually(() => adaLive.events[0] && bobLive.events[0]);
      expect(adaLive.events[0]).toMatchObject({
        amount: '-1500.00',
        balanceAfter: '3500.00',
        counterpartyName: 'Bob Test',
      });
      expect(bobLive.events[0]).toMatchObject({
        amount: '1500.00',
        balanceAfter: '1500.00',
        counterpartyName: 'Ada Test',
      });

      await mailTo(ada.email, 'You sent NGN 1,500.00');
      await mailTo(bob.email, 'You received NGN 1,500.00');
      await new Promise((resolve) => setTimeout(resolve, 500));
      expect(adaLive.events).toHaveLength(1);
      expect(bobLive.events).toHaveLength(1);
      expect(eveLive.events).toHaveLength(0);
      expect(mails.filter((m) => m.subject.includes('1,500.00'))).toHaveLength(
        2,
      );
    } finally {
      await copy.close();
    }
  });

  it('sends nothing for a transfer that is refused', async () => {
    const ada = await customer('Ada', '1.00');
    const bob = await customer('Bob');
    const { events } = await listen(bob.accessToken);
    await transfer(ada.accessToken, bob.accountNumber, '77').expect(422);
    await new Promise((resolve) => setTimeout(resolve, 500));
    expect(events).toHaveLength(0);
    expect(mails.some((m) => m.subject.includes('77.00'))).toBe(false);
  });

  it('tries again when the mail server fails, without failing sign-up', async () => {
    failMail(1);
    const { email } = await signUp('Ada');
    await mailTo(email, 'verification code');
  });

  it('sends one code however often it is asked within a minute', async () => {
    const { email } = await signUp('Ada');
    await mailTo(email, 'verification code');
    for (let i = 0; i < 3; i++) {
      await api()
        .post('/api/users/resend-verification')
        .send({ email })
        .expect(200);
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
    expect(mails.filter((m) => m.to === email)).toHaveLength(1);
  });
});
