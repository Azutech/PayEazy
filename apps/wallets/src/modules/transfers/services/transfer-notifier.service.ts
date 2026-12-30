import { InjectQueue } from '@nestjs/bullmq';
import { Injectable } from '@nestjs/common';
import type { Queue } from 'bullmq';
import { enqueue } from 'libs/common/queue';
import {
  LIVE_QUEUE,
  MAIL_QUEUE,
  TRANSACTION,
  type TransactionJob,
} from 'libs/contracts/notifications';
import type { LedgerLine } from '../repositories/ledger.repository';
import { toTransactionView } from '../mappers/transaction.mapper';

@Injectable()
export class TransferNotifierService {
  constructor(
    @InjectQueue(MAIL_QUEUE) private readonly mail: Queue,
    @InjectQueue(LIVE_QUEUE) private readonly live: Queue,
  ) {}

  /** Tells every customer in a transaction. Never delays or fails it. */
  notify(lines: LedgerLine[]): void {
    for (const line of lines) {
      const userId = line.account.wallet?.userId;
      if (!userId) continue; // the bank's own account
      const job: TransactionJob = {
        userId,
        transaction: toTransactionView(line),
      };
      enqueue(this.mail, TRANSACTION, job);
      enqueue(this.live, TRANSACTION, job);
    }
  }
}
