import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { requireEnv } from 'libs/common/env';
import { HealthController } from 'libs/common/health.controller';
import { queueOptions } from 'libs/common/queue';
import { DatabaseModule } from './infrastructure/database/database.module';
import { TransfersModule } from './modules/transfers/transfers.module';
import { WalletsModule } from './modules/wallets/wallets.module';

requireEnv(
  'WALLETS_DATABASE_URL',
  'WALLETS_GRPC_BIND',
  'REDIS_URL',
  'INTERNAL_SERVICE_TOKEN',
);

@Module({
  imports: [
    BullModule.forRootAsync({ useFactory: queueOptions }),
    DatabaseModule,
    WalletsModule,
    TransfersModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
