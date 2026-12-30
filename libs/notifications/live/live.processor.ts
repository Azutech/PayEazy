import { OnWorkerEvent, Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { type Job, UnrecoverableError } from 'bullmq';
import { LIVE_QUEUE } from 'libs/queues/queue.names';
import { TRANSACTION, transactionJob } from '../notification.jobs';
import { NotificationsGateway } from './notifications.gateway';

/** Pushes queued events. Someone who is offline sees them in their history. */
@Processor(LIVE_QUEUE, { concurrency: 20 })
export class LiveProcessor extends WorkerHost {
  private readonly logger = new Logger(LiveProcessor.name);

  constructor(private readonly gateway: NotificationsGateway) {
    super();
  }

  process(job: Job<unknown>): Promise<void> {
    if (job.name !== TRANSACTION) {
      throw new UnrecoverableError(`Unknown live job ${job.name}`);
    }
    const { userId, transaction } = transactionJob.parse(job.data);
    this.gateway.send(userId, TRANSACTION, transaction);
    return Promise.resolve();
  }

  @OnWorkerEvent('failed')
  onFailed(job: Job | undefined, error: Error) {
    this.logger.warn(`Live job ${job?.id} failed: ${error.message}`);
  }

  @OnWorkerEvent('error')
  onError(error: Error) {
    this.logger.error(error.message);
  }
}
