import { OnWorkerEvent, Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { type Job, UnrecoverableError } from 'bullmq';
import { MAIL_QUEUE } from 'libs/queues/queue.names';
import {
  TRANSACTION,
  transactionJob,
  VERIFICATION_CODE,
  verificationCodeJob,
} from '../notification.jobs';
import { MailDirectory } from './mail.directory';
import { type Mail, MailerService } from './mailer.service';
import { transactionMail, verificationMail } from './mail.templates';

/** Sends queued mail. A send that throws is tried again by BullMQ. */
@Processor(MAIL_QUEUE, { concurrency: 5 })
export class MailProcessor extends WorkerHost {
  private readonly logger = new Logger(MailProcessor.name);

  constructor(
    private readonly directory: MailDirectory,
    private readonly mailer: MailerService,
  ) {
    super();
  }

  async process(job: Job<unknown>): Promise<void> {
    const mail = await this.compose(job);
    if (!mail) return;
    try {
      await this.mailer.send(mail);
    } catch (error) {
      // The server refused the address itself, so trying again cannot help.
      const { code, responseCode } = error as {
        code?: string;
        responseCode?: number;
      };
      if (code === 'EENVELOPE' && (responseCode ?? 0) >= 500) {
        throw new UnrecoverableError(`Address refused (${responseCode})`);
      }
      throw error;
    }
  }

  @OnWorkerEvent('failed')
  onFailed(job: Job | undefined, error: Error) {
    this.logger.warn(
      `Mail job ${job?.id} (${job?.name}) failed, attempt ${job?.attemptsMade}: ${error.message}`,
    );
  }

  @OnWorkerEvent('error')
  onError(error: Error) {
    this.logger.error(error.message);
  }

  /** Null when there is no longer anything to send. */
  private async compose(job: Job<unknown>): Promise<Mail | null> {
    switch (job.name) {
      case VERIFICATION_CODE: {
        const { userId } = verificationCodeJob.parse(job.data);
        const issued = await this.directory.issueCode(userId);
        return issued && { to: issued.email, ...verificationMail(issued.code) };
      }
      case TRANSACTION: {
        const { userId, transaction } = transactionJob.parse(job.data);
        const to = await this.directory.findEmail(userId);
        return to ? { to, ...transactionMail(transaction) } : null;
      }
      default:
        throw new UnrecoverableError(`Unknown mail job ${job.name}`);
    }
  }
}
