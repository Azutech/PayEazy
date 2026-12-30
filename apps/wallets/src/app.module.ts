import { Module } from '@nestjs/common';
import { requireEnv } from 'libs/common/env';
import { HealthController } from 'libs/common/health.controller';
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
  imports: [DatabaseModule, WalletsModule, TransfersModule],
  controllers: [HealthController],
})
export class AppModule {}
