import { createHmac, randomInt, timingSafeEqual } from 'crypto';
import { Injectable } from '@nestjs/common';
import { env } from 'libs/common/env';
import { VerificationRepository } from '../repositories/verification.repository';

const LIFETIME_MS = 15 * 60_000;
const MAX_ATTEMPTS = 5;

@Injectable()
export class VerificationService {
  constructor(private readonly codes: VerificationRepository) {}

  /** Makes a new code, which replaces any earlier one. */
  async issueCode(userId: string): Promise<string> {
    const code = String(randomInt(100_000, 1_000_000));
    await this.codes.replace(
      userId,
      this.hash(userId, code),
      new Date(Date.now() + LIFETIME_MS),
    );
    return code;
  }

  async consume(userId: string, code: string): Promise<boolean> {
    // Count the attempt before comparing, so parallel guesses cannot slip past.
    if (!(await this.codes.claimAttempt(userId, MAX_ATTEMPTS))) return false;
    const given = this.hash(userId, code);
    const stored = await this.codes.findHash(userId);
    if (!stored || !timingSafeEqual(Buffer.from(stored), Buffer.from(given))) {
      return false;
    }
    return this.codes.use(userId, given);
  }

  // Keyed, because a bare hash of six digits is reversed in milliseconds.
  private hash(userId: string, code: string): string {
    return createHmac('sha256', env('JWT_SECRET'))
      .update(`email-verification:${userId}:${code}`)
      .digest('hex');
  }
}
