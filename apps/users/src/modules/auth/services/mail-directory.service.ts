import { Injectable } from '@nestjs/common';
import { MailDirectory } from 'libs/notifications/mail/mail.directory';
import { UsersRepository } from '../../users/repositories/users.repository';
import { VerificationService } from './verification.service';

/** Answers the mail worker's questions about customers. */
@Injectable()
export class MailDirectoryService extends MailDirectory {
  constructor(
    private readonly users: UsersRepository,
    private readonly verification: VerificationService,
  ) {
    super();
  }

  async findEmail(userId: string): Promise<string | null> {
    const user = await this.users.findById(userId);
    return user?.email ?? null;
  }

  async issueCode(userId: string) {
    const user = await this.users.findById(userId);
    if (!user || user.emailVerifiedAt) return null;
    const code = await this.verification.issueCode(userId);
    return { email: user.email, code };
  }
}
