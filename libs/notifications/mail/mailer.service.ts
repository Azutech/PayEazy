import { Injectable, Logger } from '@nestjs/common';
import { createTransport, type Transporter } from 'nodemailer';
import { env, requireEnv } from 'libs/common/env';

export interface Mail {
  to: string;
  subject: string;
  text: string;
}

/** Sends through SMTP, or prints to the log when SMTP_HOST is not set. */
@Injectable()
export class MailerService {
  private readonly logger = new Logger(MailerService.name);
  private readonly transport = this.connect();

  async send(mail: Mail): Promise<void> {
    if (!this.transport) {
      this.logger.warn(
        `SMTP_HOST is not set. Mail for ${mail.to}: ${mail.subject}\n${mail.text}`,
      );
      return;
    }
    await this.transport.sendMail({ from: env('MAIL_FROM'), ...mail });
  }

  private connect(): Transporter | null {
    if (!process.env.SMTP_HOST && process.env.NODE_ENV !== 'production') {
      return null;
    }
    requireEnv('SMTP_HOST', 'SMTP_PORT', 'SMTP_USER', 'SMTP_PASS', 'MAIL_FROM');
    const port = Number(env('SMTP_PORT'));
    return createTransport({
      host: env('SMTP_HOST'),
      port,
      // 465 is encrypted from the start; others must upgrade before signing in.
      secure: port === 465,
      requireTLS: port !== 465,
      auth: { user: env('SMTP_USER'), pass: env('SMTP_PASS') },
      connectionTimeout: 10_000,
    });
  }
}
