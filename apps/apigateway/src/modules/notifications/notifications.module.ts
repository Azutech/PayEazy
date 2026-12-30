import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { queueOptions } from 'libs/common/queue';
import { LIVE_QUEUE } from 'libs/contracts/notifications';
import { AuthModule } from '../auth/auth.module';
import { LiveProcessor } from './processors/live.processor';
import { NotificationsGateway } from './gateways/notifications.gateway';

@Module({
  imports: [
    AuthModule,
    BullModule.forRootAsync({ useFactory: queueOptions }),
    BullModule.registerQueue({ name: LIVE_QUEUE }),
  ],
  providers: [LiveProcessor, NotificationsGateway],
})
export class NotificationsModule {}
