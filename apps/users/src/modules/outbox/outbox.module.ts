import { Module } from '@nestjs/common';
import { ClientsModule } from '@nestjs/microservices';
import { redisClient } from 'libs/common/redis';
import { OutboxRelayService } from './services/outbox-relay.service';
import { OutboxRepository } from './repositories/outbox.repository';

@Module({
  imports: [
    ClientsModule.registerAsync([
      { name: 'WALLETS_REDIS', useFactory: redisClient },
    ]),
  ],
  providers: [OutboxRelayService, OutboxRepository],
  exports: [OutboxRelayService],
})
export class OutboxModule {}
