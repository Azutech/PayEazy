import { Module } from '@nestjs/common';
import { requireEnv } from 'libs/common/env';
import { AuthModule } from './auth/auth.module';

requireEnv(
  'USERS_DATABASE_URL',
  'USERS_GRPC_BIND',
  'REDIS_URL',
  'JWT_SECRET',
  'INTERNAL_SERVICE_TOKEN',
);

@Module({
  imports: [AuthModule],
})
export class UsersModule {}
