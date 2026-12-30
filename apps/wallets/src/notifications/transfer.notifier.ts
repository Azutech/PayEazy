import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger } from '@nestjs/common';
import type { Queue } from 'bullmq';
import { enqueue } from 'libs/common/queue';
import {
  LIVE_QUEUE,
  MAIL_QUEUE,
  TRANSACTION,
  type TransactionJob,
} from 'libs/contracts/notifications';
import { PrismaService } from '../database/prisma.service';
import { transactionView } from '../transfers/transaction.view';

@Injectable()
export class TransferNotifier {
  private readonly logger = new Logger(TransferNotifier.name);

  constructor(
    private readonly prisma: PrismaService,
    @InjectQueue(MAIL_QUEUE) private readonly mail: Queue,
    @InjectQueue(LIVE_QUEUE) private readonly live: Queue,
  ) {}

  /** Tells every customer in a committed transaction. Never delays or fails it. */
  notify(transactionId: string): void {
    this.queueJobs(transactionId).catch((error) => this.logger.error(error));
  }

  private async queueJobs(transactionId: string): Promise<void> {
    const entries = await this.prisma.ledgerEntry.findMany({
      where: { transactionId },
      include: { transaction: true, account: { include: { wallet: true } } },
    });
    for (const entry of entries) {
      const userId = entry.account.wallet?.userId;
      if (!userId) continue; // the bank's own account
      const job: TransactionJob = {
        userId,
        transaction: transactionView(entry),
      };
      enqueue(this.mail, TRANSACTION, job);
      enqueue(this.live, TRANSACTION, job);
    }
  }
}
