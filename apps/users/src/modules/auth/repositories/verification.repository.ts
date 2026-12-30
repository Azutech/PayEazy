import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../infrastructure/database/prisma.service';

@Injectable()
export class VerificationRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Replaces any earlier code and its count of wrong attempts. */
  async replace(
    userId: string,
    codeHash: string,
    expiresAt: Date,
  ): Promise<void> {
    const data = { codeHash, expiresAt, attempts: 0, createdAt: new Date() };
    await this.prisma.verificationCode.upsert({
      where: { userId },
      create: { userId, ...data },
      update: data,
    });
  }

  /** Counts an attempt. False when none are left or the code has expired. */
  async claimAttempt(userId: string, maxAttempts: number): Promise<boolean> {
    const { count } = await this.prisma.verificationCode.updateMany({
      where: {
        userId,
        attempts: { lt: maxAttempts },
        expiresAt: { gt: new Date() },
      },
      data: { attempts: { increment: 1 } },
    });
    return count === 1;
  }

  async findHash(userId: string): Promise<string | undefined> {
    const row = await this.prisma.verificationCode.findUnique({
      where: { userId },
    });
    return row?.codeHash;
  }

  /** False if someone else used it first. */
  async use(userId: string, codeHash: string): Promise<boolean> {
    const { count } = await this.prisma.verificationCode.deleteMany({
      where: { userId, codeHash },
    });
    return count === 1;
  }
}
