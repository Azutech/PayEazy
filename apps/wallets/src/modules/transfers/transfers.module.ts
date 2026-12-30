import { Module } from '@nestjs/common';
import { PublisherModule } from 'libs/notifications/publisher/publisher.module';
import { WalletsModule } from '../wallets/wallets.module';
import { LedgerRepository } from './repositories/ledger.repository';
import { TransfersController } from './controllers/transfers.controller';
import { TransfersService } from './services/transfers.service';

@Module({
  imports: [PublisherModule, WalletsModule],
  controllers: [TransfersController],
  providers: [LedgerRepository, TransfersService],
})
export class TransfersModule {}
