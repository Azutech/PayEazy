import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { LIVE_QUEUE, MAIL_QUEUE } from 'libs/contracts/notifications';
import { WalletsModule } from '../wallets/wallets.module';
import { LedgerRepository } from './ledger.repository';
import { TransferNotifier } from './transfer.notifier';
import { TransfersController } from './transfers.controller';
import { TransfersService } from './transfers.service';

@Module({
  imports: [
    BullModule.registerQueue({ name: MAIL_QUEUE }, { name: LIVE_QUEUE }),
    WalletsModule,
  ],
  controllers: [TransfersController],
  providers: [LedgerRepository, TransferNotifier, TransfersService],
})
export class TransfersModule {}
