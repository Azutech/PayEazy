import { Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { requireEnv } from 'libs/common/env';
import { AuthModule } from './auth/auth.module';
import { ClientsProvider } from './common/clients';
import { RpcExceptionFilter } from './common/rpc-exception.filter';
import { DashboardModule } from './dashboard/dashboard.module';
import { GatewayHealthController } from './health/health.controller';
import { NotificationsModule } from './notifications/notifications.module';
import { TransfersModule } from './transfers/transfers.module';
import { WalletsModule } from './wallets/wallets.module';

requireEnv(
  'APIGATEWAY_PORT',
  'USERS_GRPC_URL',
  'WALLETS_GRPC_URL',
  'REDIS_URL',
  'JWT_SECRET',
  'INTERNAL_SERVICE_TOKEN',
);

@Module({
  imports: [
    ThrottlerModule.forRoot([{ limit: 100, ttl: 60_000 }]),
    ClientsProvider,
    AuthModule,
    DashboardModule,
    WalletsModule,
    TransfersModule,
    NotificationsModule,
  ],
  controllers: [GatewayHealthController],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_FILTER, useClass: RpcExceptionFilter },
  ],
})
export class AppModule {}
