import { Module } from '@nestjs/common';
import { requireEnv } from 'libs/common/env';
import { HEALTH_PROBE, HealthController } from 'libs/common/health.controller';
import { DatabaseModule } from './database/database.module';
import { PrismaService } from './database/prisma.service';
import { TransfersModule } from './transfers/transfers.module';
import { WalletsModule } from './wallets/wallets.module';

requireEnv(
  'WALLETS_DATABASE_URL',
  'WALLETS_GRPC_BIND',
  'REDIS_URL',
  'INTERNAL_SERVICE_TOKEN',
);

@Module({
  imports: [DatabaseModule, WalletsModule, TransfersModule],
  controllers: [HealthController],
  providers: [
    {
      provide: HEALTH_PROBE,
      inject: [PrismaService],
      useFactory: (prisma: PrismaService) => () => prisma.$queryRaw`SELECT 1`,
    },
  ],
})
export class AppModule {}
