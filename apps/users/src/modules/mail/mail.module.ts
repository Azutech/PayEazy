import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { UsersModule } from '../users/users.module';
import { MailProcessor } from './processors/mail.processor';
import { MailerService } from './services/mailer.service';

@Module({
  imports: [AuthModule, UsersModule],
  providers: [MailerService, MailProcessor],
})
export class MailModule {}
