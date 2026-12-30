import { InjectQueue } from '@nestjs/bullmq';
import { Injectable } from '@nestjs/common';
import type { Queue } from 'bullmq';
import { enqueue } from 'libs/queues/enqueue';
import { LIVE_QUEUE, MAIL_QUEUE } from 'libs/queues/queue.names';
import {
  TRANSACTION,
  type TransactionJob,
  VERIFICATION_CODE,
  type VerificationCodeJob,
} from '../notification.jobs';

const RESEND_AFTER_MS = 60_000;

/** How services ask for a notification. Never delays or fails the caller. */
@Injectable()
export class NotificationsPublisher {
  constructor(
    @InjectQueue(MAIL_QUEUE) private readonly mail: Queue,
    @InjectQueue(LIVE_QUEUE) private readonly live: Queue,
  ) {}

  /** Emails a code, unless one was asked for in the last minute. */
  verificationCode(userId: string): void {
    enqueue<VerificationCodeJob>(
      this.mail,
      VERIFICATION_CODE,
      { userId },
      { deduplication: { id: userId, ttl: RESEND_AFTER_MS } },
    );
  }

  /** Tells one customer about their side of a transaction. */
  transaction(job: TransactionJob): void {
    enqueue(this.mail, TRANSACTION, job);
    enqueue(this.live, TRANSACTION, job);
  }
}
