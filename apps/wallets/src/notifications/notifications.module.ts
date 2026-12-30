import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { queueOptions } from 'libs/common/queue';
import { LIVE_QUEUE, MAIL_QUEUE } from 'libs/contracts/notifications';
import { TransferNotifier } from './transfer.notifier';

@Module({
  imports: [
    BullModule.forRootAsync({ useFactory: queueOptions }),
    BullModule.registerQueue({ name: MAIL_QUEUE }, { name: LIVE_QUEUE }),
  ],
  providers: [TransferNotifier],
  exports: [TransferNotifier],
})
export class NotificationsModule {}
