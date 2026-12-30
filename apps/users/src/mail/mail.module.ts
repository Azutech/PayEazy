import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { UsersModule } from '../users/users.module';
import { MailProcessor } from './mail.processor';
import { Mailer } from './mailer';

@Module({
  imports: [AuthModule, UsersModule],
  providers: [Mailer, MailProcessor],
})
export class MailModule {}
