import { createHmac, randomInt, timingSafeEqual } from 'crypto';
import { InjectQueue } from '@nestjs/bullmq';
import { Injectable } from '@nestjs/common';
import type { Queue } from 'bullmq';
import { env } from 'libs/common/env';
import { enqueue } from 'libs/common/queue';
import {
  MAIL_QUEUE,
  VERIFICATION_CODE,
  type VerificationCodeJob,
} from 'libs/contracts/notifications';
import { PrismaService } from '../database/prisma.service';

const LIFETIME_MS = 15 * 60_000;
const RESEND_AFTER_MS = 60_000;
const MAX_ATTEMPTS = 5;

@Injectable()
export class VerificationService {
  constructor(
    private readonly prisma: PrismaService,
    @InjectQueue(MAIL_QUEUE) private readonly mail: Queue,
  ) {}

  /** Emails a code, unless one was asked for in the last minute. */
  requestCode(userId: string): void {
    enqueue<VerificationCodeJob>(
      this.mail,
      VERIFICATION_CODE,
      { userId },
      { deduplication: { id: userId, ttl: RESEND_AFTER_MS } },
    );
  }

  /** Makes a new code, which replaces any earlier one. */
  async issueCode(userId: string): Promise<string> {
    const code = String(randomInt(100_000, 1_000_000));
    const data = {
      codeHash: this.hash(userId, code),
      attempts: 0,
      expiresAt: new Date(Date.now() + LIFETIME_MS),
      createdAt: new Date(),
    };
    await this.prisma.verificationCode.upsert({
      where: { userId },
      create: { userId, ...data },
      update: data,
    });
    return code;
  }

  async consume(userId: string, code: string): Promise<boolean> {
    // Count the attempt before comparing, so parallel guesses cannot slip past.
    const claimed = await this.prisma.verificationCode.updateMany({
      where: {
        userId,
        attempts: { lt: MAX_ATTEMPTS },
        expiresAt: { gt: new Date() },
      },
      data: { attempts: { increment: 1 } },
    });
    if (claimed.count === 0) return false;
    const codeHash = this.hash(userId, code);
    const row = await this.prisma.verificationCode.findUnique({
      where: { userId },
    });
    if (
      !row ||
      !timingSafeEqual(Buffer.from(row.codeHash), Buffer.from(codeHash))
    ) {
      return false;
    }
    const used = await this.prisma.verificationCode.deleteMany({
      where: { userId, codeHash },
    });
    return used.count === 1;
  }

  // Keyed, because a bare hash of six digits is reversed in milliseconds.
  private hash(userId: string, code: string): string {
    return createHmac('sha256', env('JWT_SECRET'))
      .update(`email-verification:${userId}:${code}`)
      .digest('hex');
  }
}
