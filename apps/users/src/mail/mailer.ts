import { Injectable, Logger } from '@nestjs/common';
import { createTransport } from 'nodemailer';

@Injectable()
export class Mailer {
  private readonly logger = new Logger(Mailer.name);
  private readonly transport = process.env.SMTP_URL
    ? createTransport(process.env.SMTP_URL)
    : null;

  constructor() {
    if (!this.transport && process.env.NODE_ENV === 'production') {
      throw new Error('SMTP_URL is required in production');
    }
  }

  async sendVerificationCode(email: string, code: string): Promise<void> {
    if (!this.transport) {
      this.logger.warn(`SMTP_URL is not set. Code for ${email}: ${code}`);
      return;
    }
    await this.transport.sendMail({
      from: process.env.MAIL_FROM,
      to: email,
      subject: 'Your Wallet Bank verification code',
      text: `Your code is ${code}. It works for 15 minutes.\n\nIf you did not ask for it, ignore this email.`,
    });
  }
}
