import { Module } from '@nestjs/common';
import { requireEnv } from 'libs/common/env';
import { HEALTH_PROBE, HealthController } from 'libs/common/health.controller';
import { PrismaService } from './database/prisma.service';
import { LedgerService } from './ledger/ledger.service';
import { PinService } from './wallets/pin.service';
import { WalletsController } from './wallets/wallets.controller';
import { WalletsService } from './wallets/wallets.service';

requireEnv(
  'WALLETS_DATABASE_URL',
  'WALLETS_GRPC_BIND',
  'INTERNAL_SERVICE_TOKEN',
);

@Module({
  controllers: [WalletsController, HealthController],
  providers: [
    LedgerService,
    PinService,
    PrismaService,
    WalletsService,
    {
      provide: HEALTH_PROBE,
      inject: [PrismaService],
      useFactory: (prisma: PrismaService) => () => prisma.$queryRaw`SELECT 1`,
    },
  ],
})
export class WalletsModule {}
