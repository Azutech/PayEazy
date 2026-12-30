import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { env } from 'libs/common/env';
import { JWT_AUDIENCE, JWT_ISSUER } from 'libs/common/jwt';
import { AuthController } from './controllers/auth.controller';
import { AuthGuard } from 'libs/guards/auth.guard';

/** Importing this protects every route in the app that is not @Public(). */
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
  ],
  controllers: [AuthController],
  providers: [{ provide: APP_GUARD, useClass: AuthGuard }],
  exports: [JwtModule],
})
export class AuthModule {}
