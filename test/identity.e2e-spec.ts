import { randomUUID } from 'crypto';
import { JwtService } from '@nestjs/jwt';
import type { Session } from 'libs/contracts/auth';
import type { UserProfile } from 'libs/contracts/dashboard';
import { query } from './database';
import { USERS_DB } from './env';
import { PASSWORD, useBank } from './bank';

describe('identity', () => {
  const {
    api,
    bearer,
    signUp,
    login,
    verifiedUser,
    dashboard,
    codeFor,
    mails,
  } = useBank();

  describe('the bugs from the review', () => {
    it('answers a successful login, with tokens', async () => {
      const user = await verifiedUser('Ada');
      expect(user.accessToken).toBeTruthy();
      expect(user.refreshToken).toBeTruthy();
    });

    it("shows each user their own dashboard, and nobody else's", async () => {
      const [ada, bob] = [await verifiedUser('Ada'), await verifiedUser('Bob')];
      const [a, b] = [
        await dashboard(ada.accessToken),
        await dashboard(bob.accessToken),
      ];
      expect(a.user.email).toBe(ada.email);
      expect(b.user.email).toBe(bob.email);
      expect(a.wallet.id).not.toBe(b.wallet.id);
      const forced = await api()
        .get(`/api/users/dashboard?userId=${b.user.id}`)
        .set(bearer(ada.accessToken));
      expect((forced.body as { user: UserProfile }).user.id).toBe(a.user.id);
    });

    it('refuses missing, forged and foreign tokens', async () => {
      await api().get('/api/users/dashboard').expect(401);
      const sub = randomUUID();
      const forged = [
        new JwtService({ secret: 'x'.repeat(40) }).sign({ sub }),
        new JwtService({ secret: process.env.JWT_SECRET }).sign({ sub }),
      ];
      for (const token of forged) {
        await api().get('/api/users/dashboard').set(bearer(token)).expect(401);
      }
    });

    it('never returns the code, and ties it to one email', async () => {
      const ada = await signUp('Ada');
      const bob = await signUp('Bob');
      const resend = await api()
        .post('/api/users/resend-verification')
        .send({ email: ada.email })
        .expect(200);
      expect(JSON.stringify(resend.body)).not.toMatch(/\d{6}/);
      const unknown = await api()
        .post('/api/users/resend-verification')
        .send({ email: 'nobody@example.test' })
        .expect(200);
      expect(unknown.body).toEqual(resend.body);
      await api()
        .post('/api/users/verification')
        .send({ email: bob.email, code: await codeFor(ada.email) })
        .expect(400);
      expect((await login(bob.email)).status).toBe(403);
    });

    it('stops accepting even the right code after 5 wrong ones', async () => {
      const { email } = await signUp('Ada');
      const right = await codeFor(email);
      const wrong = right === '111111' ? '222222' : '111111';
      const tries = [wrong, wrong, wrong, wrong, wrong, right];
      for (const code of tries) {
        await api()
          .post('/api/users/verification')
          .send({ email, code })
          .expect(400);
      }
    });

    it('does not let a deactivated user verify their way back in', async () => {
      const { email } = await verifiedUser('Ada');
      await query(
        USERS_DB,
        `UPDATE "User" SET "isActive" = false WHERE "email" = $1`,
        [email],
      );
      const before = mails.length;
      await api()
        .post('/api/users/resend-verification')
        .send({ email })
        .expect(200);
      await new Promise((resolve) => setTimeout(resolve, 500));
      expect(mails).toHaveLength(before);
      expect((await login(email)).status).toBe(403);
    });

    it('treats one phone number in two formats as the same', async () => {
      const { phoneNumber } = await signUp('Ada');
      await api()
        .post('/api/users/register')
        .send({
          firstName: 'Eve',
          lastName: 'Test',
          email: 'eve@example.test',
          phoneNumber: `+234 ${phoneNumber.slice(1)}`,
          password: PASSWORD,
        })
        .expect(409);
    });

    it('answers bad input with 400, not 409 or 500', async () => {
      const good = {
        firstName: 'A',
        lastName: 'B',
        email: 'ok@example.test',
        phoneNumber: '08039999999',
        password: PASSWORD,
      };
      for (const bad of [
        {},
        { ...good, email: 'not-an-email' },
        { ...good, phoneNumber: 'abc' },
        { ...good, password: 'weak' },
        { ...good, isActive: true },
      ]) {
        await api().post('/api/users/register').send(bad).expect(400);
      }
    });

    it('does not reveal which emails have accounts', async () => {
      const { email } = await verifiedUser('Ada');
      const wrong = await login(email, 'nope');
      const unknown = await login('nobody@example.test', 'nope');
      expect(wrong.status).toBe(401);
      expect(unknown.body).toEqual(wrong.body);
    });
  });

  describe('sessions', () => {
    it('rotates refresh tokens and ends every session on reuse', async () => {
      const { refreshToken } = await verifiedUser('Ada');
      const refresh = (token: string) =>
        api().post('/api/users/refresh').send({ refreshToken: token });
      const second = (await refresh(refreshToken).expect(200)).body as Session;
      await refresh(refreshToken).expect(401);
      await refresh(second.refreshToken).expect(401);
    });

    it('ends the session on logout', async () => {
      const { refreshToken } = await verifiedUser('Ada');
      await api().post('/api/users/logout').send({ refreshToken }).expect(200);
      await api().post('/api/users/refresh').send({ refreshToken }).expect(401);
    });
  });
});
