import { Metadata } from '@grpc/grpc-js';
import { firstValueFrom } from 'rxjs';
import { useBank } from './bank';

describe('between services', () => {
  const {
    api,
    bearer,
    verifiedUser,
    dashboard,
    startWallets,
    stopWallets,
    walletService,
  } = useBank();

  describe('service boundaries', () => {
    it('refuses callers without the internal token', async () => {
      const call = firstValueFrom(
        walletService().getWallet({ userId: 'x' }, new Metadata()),
      );
      await expect(call).rejects.toMatchObject({ details: 'Untrusted caller' });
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
      await startWallets();
      const waitForReady = async () => {
        for (let i = 0; i < 60; i++) {
          const res = await api().get('/api/health/ready');
          if (res.status === 200) return;
          await new Promise((resolve) => setTimeout(resolve, 250));
        }
        throw new Error('Wallet service did not come back');
      };
      await waitForReady();
      const { wallet } = await dashboard(user.accessToken);
      expect(wallet.holderName).toBe('Ada Test');
    });
  });
});
