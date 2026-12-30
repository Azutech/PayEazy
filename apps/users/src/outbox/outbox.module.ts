import { Module } from '@nestjs/common';
import { ClientsModule } from '@nestjs/microservices';
import { redisClient } from 'libs/common/redis';
import { OutboxRelay } from './outbox.relay';
import { OutboxRepository } from './outbox.repository';

@Module({
  imports: [
    ClientsModule.registerAsync([
      { name: 'WALLETS_REDIS', useFactory: redisClient },
    ]),
  ],
  providers: [OutboxRelay, OutboxRepository],
  exports: [OutboxRelay],
})
export class OutboxModule {}
