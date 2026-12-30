import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { ClientsModule } from '@nestjs/microservices';
import { env } from 'libs/common/env';
import { HEALTH_PROBE, HealthController } from 'libs/common/health.controller';
import { JWT_AUDIENCE, JWT_ISSUER } from 'libs/common/jwt';
import { queueOptions } from 'libs/common/queue';
import { redisClient } from 'libs/common/redis';
import { MAIL_QUEUE } from 'libs/contracts/notifications';
import { PrismaService } from '../database/prisma.service';
import { MailProcessor } from '../mail/mail.processor';
import { Mailer } from '../mail/mailer';
import { OutboxRelay } from '../outbox/outbox.relay';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { SessionService } from './session.service';
import { VerificationService } from './verification.service';

@Module({
  imports: [
    BullModule.forRootAsync({ useFactory: queueOptions }),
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
    ClientsModule.registerAsync([
      { name: 'WALLETS_REDIS', useFactory: redisClient },
    ]),
  ],
  controllers: [AuthController, HealthController],
  providers: [
    AuthService,
    Mailer,
    MailProcessor,
    OutboxRelay,
    PrismaService,
    SessionService,
    VerificationService,
    {
      provide: HEALTH_PROBE,
      inject: [PrismaService],
      useFactory: (prisma: PrismaService) => () => prisma.$queryRaw`SELECT 1`,
    },
  ],
})
export class AuthModule {}
