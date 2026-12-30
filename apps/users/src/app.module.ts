import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { requireEnv } from 'libs/common/env';
import { HealthController } from 'libs/common/health.controller';
import { queueOptions } from 'libs/common/queue';
import { AuthModule } from './auth/auth.module';
import { DatabaseModule } from './database/database.module';
import { MailModule } from './mail/mail.module';
import { OutboxModule } from './outbox/outbox.module';
import { UsersModule } from './users/users.module';

requireEnv(
  'USERS_DATABASE_URL',
  'USERS_GRPC_BIND',
  'REDIS_URL',
  'JWT_SECRET',
  'INTERNAL_SERVICE_TOKEN',
);

@Module({
  imports: [
    BullModule.forRootAsync({ useFactory: queueOptions }),
    DatabaseModule,
    AuthModule,
    UsersModule,
    MailModule,
    OutboxModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
