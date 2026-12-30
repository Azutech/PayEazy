import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { env } from 'libs/common/env';
import { JWT_AUDIENCE, JWT_ISSUER } from 'libs/common/jwt';
import { MAIL_QUEUE } from 'libs/contracts/notifications';
import { OutboxModule } from '../outbox/outbox.module';
import { UsersModule } from '../users/users.module';
import { AuthController } from './controllers/auth.controller';
import { AuthService } from './services/auth.service';
import { SessionService } from './services/session.service';
import { SessionsRepository } from './repositories/sessions.repository';
import { VerificationRepository } from './repositories/verification.repository';
import { VerificationService } from './services/verification.service';

@Module({
  imports: [
    BullModule.registerQueue({ name: MAIL_QUEUE }),
    JwtModule.registerAsync({
      useFactory: () => ({
        secret: env('JWT_SECRET'),
        signOptions: {
          algorithm: 'HS256',
          issuer: JWT_ISSUER,
          audience: JWT_AUDIENCE,
        },
      }),
    }),
    OutboxModule,
    UsersModule,
  ],
  controllers: [AuthController],
  providers: [
    AuthService,
    SessionService,
    SessionsRepository,
    VerificationRepository,
    VerificationService,
  ],
  exports: [VerificationService],
})
export class AuthModule {}
