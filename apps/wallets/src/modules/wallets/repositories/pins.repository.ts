import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../infrastructure/database/prisma.service';

@Injectable()
export class PinsRepository {
  constructor(private readonly prisma: PrismaService) {}

  findWallet(userId: string) {
    return this.prisma.wallet.findUnique({
      where: { userId },
      select: { id: true, pinHash: true },
    });
  }

  async findHash(walletId: string): Promise<string | null> {
    const wallet = await this.prisma.wallet.findUniqueOrThrow({
      where: { id: walletId },
    });
    return wallet.pinHash;
  }

  /** False if the PIN is no longer `oldHash`, so two changes cannot both win. */
  async replace(
    walletId: string,
    oldHash: string | null,
    newHash: string,
  ): Promise<boolean> {
    const { count } = await this.prisma.wallet.updateMany({
      where: { id: walletId, pinHash: oldHash },
      data: { pinHash: newHash },
    });
    return count === 1;
  }

  async unlockIfDue(walletId: string): Promise<void> {
    await this.prisma.wallet.updateMany({
      where: { id: walletId, pinLockedUntil: { lte: new Date() } },
      data: { pinAttempts: 0, pinLockedUntil: null },
    });
  }

  /** Counts an attempt. False when none are left. */
  async claimAttempt(walletId: string, maxAttempts: number): Promise<boolean> {
    const { count } = await this.prisma.wallet.updateMany({
      where: { id: walletId, pinAttempts: { lt: maxAttempts } },
      data: { pinAttempts: { increment: 1 } },
    });
    return count === 1;
  }

  async lockIfSpent(
    walletId: string,
    maxAttempts: number,
    until: Date,
  ): Promise<void> {
    await this.prisma.wallet.updateMany({
      where: {
        id: walletId,
        pinAttempts: { gte: maxAttempts },
        pinLockedUntil: null,
      },
      data: { pinLockedUntil: until },
    });
  }

  async resetAttempts(walletId: string): Promise<void> {
    await this.prisma.wallet.updateMany({
      where: { id: walletId, pinLockedUntil: null },
      data: { pinAttempts: 0 },
    });
  }
}
