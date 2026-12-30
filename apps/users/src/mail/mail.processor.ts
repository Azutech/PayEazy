import { OnWorkerEvent, Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { type Job, UnrecoverableError } from 'bullmq';
import {
  MAIL_QUEUE,
  TRANSACTION,
  transactionJob,
  VERIFICATION_CODE,
  verificationCodeJob,
} from 'libs/contracts/notifications';
import { VerificationService } from '../auth/verification.service';
import { PrismaService } from '../database/prisma.service';
import { type Mail, Mailer } from './mailer';
import { transactionMail, verificationMail } from './templates';

/** Sends queued mail. A send that throws is tried again by BullMQ. */
@Processor(MAIL_QUEUE, { concurrency: 5 })
export class MailProcessor extends WorkerHost {
  private readonly logger = new Logger(MailProcessor.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly mailer: Mailer,
    private readonly verification: VerificationService,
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
        const user = await this.findUser(userId);
        if (!user || user.emailVerifiedAt) return null;
        const code = await this.verification.issueCode(userId);
        return { to: user.email, ...verificationMail(code) };
      }
      case TRANSACTION: {
        const { userId, transaction } = transactionJob.parse(job.data);
        const user = await this.findUser(userId);
        return user && { to: user.email, ...transactionMail(transaction) };
      }
      default:
        throw new UnrecoverableError(`Unknown mail job ${job.name}`);
    }
  }

  private findUser(id: string) {
    return this.prisma.user.findUnique({ where: { id } });
  }
}
