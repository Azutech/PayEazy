import { status } from '@grpc/grpc-js';
import { Injectable } from '@nestjs/common';
import { compare, hash } from 'bcrypt';
import { rpcError } from 'libs/common/errors';
import type { RequestOf } from 'libs/contracts/message';
import type { walletMessages } from 'libs/contracts/wallets';
import { PrismaService } from '../database/prisma.service';

const MAX_ATTEMPTS = 5;
const LOCK_MS = 15 * 60_000;

type SetPinRequest = RequestOf<typeof walletMessages.setPin>;

@Injectable()
export class PinService {
  constructor(private readonly prisma: PrismaService) {}

  async set({ userId, pin, currentPin = '' }: SetPinRequest): Promise<void> {
    const wallet = await this.prisma.wallet.findUnique({ where: { userId } });
    if (!wallet) throw rpcError(status.NOT_FOUND, 'Wallet not found');
    if (wallet.pinHash) await this.verify(wallet.id, currentPin);
    const updated = await this.prisma.wallet.updateMany({
      // Matching the old hash stops two first-time requests both winning.
      where: { id: wallet.id, pinHash: wallet.pinHash },
      data: { pinHash: await hash(pin, 12) },
    });
    if (updated.count === 0) {
      throw rpcError(status.ABORTED, 'Your PIN was just changed. Try again.');
    }
  }

  async verify(walletId: string, pin: string): Promise<void> {
    await this.prisma.wallet.updateMany({
      where: { id: walletId, pinLockedUntil: { lte: new Date() } },
      data: { pinAttempts: 0, pinLockedUntil: null },
    });
    // Count the attempt before comparing, so parallel guesses cannot slip past.
    const claimed = await this.prisma.wallet.updateMany({
      where: { id: walletId, pinAttempts: { lt: MAX_ATTEMPTS } },
      data: { pinAttempts: { increment: 1 } },
    });
    if (claimed.count === 0) {
      await this.lockIfSpent(walletId);
      throw rpcError(
        status.RESOURCE_EXHAUSTED,
        'Too many wrong PINs. Try again in 15 minutes.',
      );
    }
    const wallet = await this.prisma.wallet.findUniqueOrThrow({
      where: { id: walletId },
    });
    if (!wallet.pinHash) {
      await this.reset(walletId);
      throw rpcError(
        status.FAILED_PRECONDITION,
        'Set a transaction PIN before you send money',
      );
    }
    if (!(await compare(pin, wallet.pinHash))) {
      await this.lockIfSpent(walletId);
      throw rpcError(status.PERMISSION_DENIED, 'Incorrect PIN');
    }
    await this.reset(walletId);
  }

  private reset(walletId: string) {
    return this.prisma.wallet.updateMany({
      where: { id: walletId, pinLockedUntil: null },
      data: { pinAttempts: 0 },
    });
  }

  private lockIfSpent(walletId: string) {
    return this.prisma.wallet.updateMany({
      where: {
        id: walletId,
        pinAttempts: { gte: MAX_ATTEMPTS },
        pinLockedUntil: null,
      },
      data: { pinLockedUntil: new Date(Date.now() + LOCK_MS) },
    });
  }
}
