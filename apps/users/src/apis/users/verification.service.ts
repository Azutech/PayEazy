import { createHmac, timingSafeEqual } from 'crypto';
import { Injectable, Logger } from '@nestjs/common';
import { env } from 'libs/common/env';
import { PrismaService } from '../../database/prisma.service';
import { Mailer } from '../../mail/mailer';
import { generateSecureCode } from './utils/user.utils';

const LIFETIME_MS = 15 * 60_000;
const RESEND_AFTER_MS = 60_000;
const MAX_ATTEMPTS = 5;

@Injectable()
export class VerificationService {
  private readonly logger = new Logger(VerificationService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly mailer: Mailer,
  ) {}

  /** Replaces any earlier code, unless one was sent in the last minute. */
  async sendCode(user: { id: string; email: string }): Promise<void> {
    const existing = await this.prisma.verificationCode.findUnique({
      where: { userId: user.id },
    });
    if (
      existing &&
      Date.now() - existing.createdAt.getTime() < RESEND_AFTER_MS
    ) {
      return;
    }
    const code = generateSecureCode();
    const data = {
      codeHash: this.hash(user.id, code),
      attempts: 0,
      expiresAt: new Date(Date.now() + LIFETIME_MS),
      createdAt: new Date(),
    };
    await this.prisma.verificationCode.upsert({
      where: { userId: user.id },
      create: { userId: user.id, ...data },
      update: data,
    });
    try {
      await this.mailer.sendVerificationCode(user.email, code);
    } catch (error) {
      // The account exists either way. Clear the code so they can resend now.
      this.logger.error(error);
      await this.prisma.verificationCode.deleteMany({
        where: { userId: user.id },
      });
    }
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
