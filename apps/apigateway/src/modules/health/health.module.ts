import { Module } from '@nestjs/common';
import { GatewayHealthController } from './controllers/health.controller';

@Module({ controllers: [GatewayHealthController] })
export class HealthModule {}
