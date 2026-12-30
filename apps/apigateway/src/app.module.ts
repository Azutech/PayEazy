import { Module, ValidationPipe } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_PIPE } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { env, requireEnv } from 'libs/common/env';
import { JWT_AUDIENCE, JWT_ISSUER } from 'libs/common/jwt';
import { AuthGuard } from './common/auth.guard';
import { ServicesModule } from './common/clients';
import { GrpcExceptionFilter } from './common/grpc-exception.filter';
import { GatewayHealthController } from './health/health.controller';
import { UsersController } from './users/users.controller';
import { WalletsController } from './wallets/wallets.controller';

requireEnv(
  'APIGATEWAY_PORT',
  'USERS_GRPC_URL',
  'WALLETS_GRPC_URL',
  'JWT_SECRET',
  'INTERNAL_SERVICE_TOKEN',
);

@Module({
  imports: [
    JwtModule.registerAsync({
      useFactory: () => ({
        secret: env('JWT_SECRET'),
        verifyOptions: {
          algorithms: ['HS256'],
          issuer: JWT_ISSUER,
          audience: JWT_AUDIENCE,
        },
      }),
    }),
    ThrottlerModule.forRoot([{ limit: 100, ttl: 60_000 }]),
    ServicesModule,
  ],
  controllers: [UsersController, WalletsController, GatewayHealthController],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: AuthGuard },
    { provide: APP_FILTER, useClass: GrpcExceptionFilter },
    {
      provide: APP_PIPE,
      useValue: new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    },
  ],
})
export class AppModule {}
