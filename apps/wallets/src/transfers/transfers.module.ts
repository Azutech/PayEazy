import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module';
import { WalletsModule } from '../wallets/wallets.module';
import { TransfersController } from './transfers.controller';
import { TransfersService } from './transfers.service';

@Module({
  imports: [WalletsModule, NotificationsModule],
  controllers: [TransfersController],
  providers: [TransfersService],
})
export class TransfersModule {}
