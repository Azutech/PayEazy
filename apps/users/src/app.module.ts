import { Module } from '@nestjs/common';
import { requireEnv } from 'libs/common/env';
import { HealthController } from 'libs/common/health.controller';
import { MailModule } from 'libs/notifications/mail/mail.module';
import { AuthModule } from './modules/auth/auth.module';
import { MailDirectoryService } from './modules/auth/services/mail-directory.service';
import { DatabaseModule } from './infrastructure/database/database.module';
import { OutboxModule } from './modules/outbox/outbox.module';
import { UsersModule } from './modules/users/users.module';

requireEnv(
  'USERS_DATABASE_URL',
  'USERS_GRPC_BIND',
  'REDIS_URL',
  'JWT_SECRET',
  'INTERNAL_SERVICE_TOKEN',
);

@Module({
  imports: [
    DatabaseModule,
    AuthModule,
    UsersModule,
    MailModule.register(AuthModule, MailDirectoryService),
    OutboxModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
