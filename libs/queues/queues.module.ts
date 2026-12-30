import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { LIVE_QUEUE, MAIL_QUEUE } from './queue.names';
import { queueOptions } from './queue.options';

/** Connects a service to every queue. New queues are added here. */
@Module({
  imports: [
    BullModule.forRootAsync({ useFactory: queueOptions }),
    BullModule.registerQueue({ name: MAIL_QUEUE }, { name: LIVE_QUEUE }),
  ],
  exports: [BullModule],
})
export class QueuesModule {}
