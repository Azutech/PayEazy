import { Module } from '@nestjs/common';
import { QueuesModule } from 'libs/queues/queues.module';
import { NotificationsPublisher } from './notifications.publisher';

@Module({
  imports: [QueuesModule],
  providers: [NotificationsPublisher],
  exports: [NotificationsPublisher],
})
export class PublisherModule {}
