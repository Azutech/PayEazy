import { Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { requireEnv } from 'libs/common/env';
import { AuthModule } from './modules/auth/auth.module';
import { ClientsProvider } from './infrastructure/clients/clients.module';
import { RpcExceptionFilter } from './common/filters/rpc-exception.filter';
import { DashboardModule } from './modules/dashboard/dashboard.module';
import { HealthModule } from './modules/health/health.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { TransfersModule } from './modules/transfers/transfers.module';
import { WalletsModule } from './modules/wallets/wallets.module';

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
    HealthModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_FILTER, useClass: RpcExceptionFilter },
  ],
})
export class AppModule {}
