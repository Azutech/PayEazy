import { Module } from '@nestjs/common';
import { PinService } from './pin.service';
import { WalletsController } from './wallets.controller';
import { WalletsService } from './wallets.service';

@Module({
  controllers: [WalletsController],
  providers: [PinService, WalletsService],
  exports: [PinService],
})
export class WalletsModule {}
