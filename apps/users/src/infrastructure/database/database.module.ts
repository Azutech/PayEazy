import { Global, Module } from '@nestjs/common';
import { HEALTH_PROBE } from 'libs/common/health.controller';
import { PrismaService } from './prisma.service';

/** Only repositories may inject PrismaService. ESLint enforces it. */
@Global()
@Module({
  providers: [
    PrismaService,
    {
      provide: HEALTH_PROBE,
      inject: [PrismaService],
      useFactory: (prisma: PrismaService) => () => prisma.$queryRaw`SELECT 1`,
    },
  ],
  exports: [PrismaService, HEALTH_PROBE],
})
export class DatabaseModule {}
