import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { LIVE_QUEUE, MAIL_QUEUE } from 'libs/contracts/notifications';
import { WalletsModule } from '../wallets/wallets.module';
import { LedgerRepository } from './repositories/ledger.repository';
import { TransferNotifierService } from './services/transfer-notifier.service';
import { TransfersController } from './controllers/transfers.controller';
import { TransfersService } from './services/transfers.service';

@Module({
  imports: [
    BullModule.registerQueue({ name: MAIL_QUEUE }, { name: LIVE_QUEUE }),
    WalletsModule,
  ],
  controllers: [TransfersController],
  providers: [LedgerRepository, TransferNotifierService, TransfersService],
})
export class TransfersModule {}
