import { Module } from '@nestjs/common';
import { requireEnv } from 'libs/common/env';
import { AuthModule } from './apis/users/auth.module';

requireEnv(
  'USERS_DATABASE_URL',
  'USERS_GRPC_BIND',
  'WALLETS_GRPC_URL',
  'JWT_SECRET',
  'INTERNAL_SERVICE_TOKEN',
);

@Module({
  imports: [AuthModule],
})
export class UsersModule {}
