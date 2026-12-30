import { Module } from '@nestjs/common';
import { PinService } from './pin.service';
import { PinsRepository } from './pins.repository';
import { WalletsController } from './wallets.controller';
import { WalletsRepository } from './wallets.repository';
import { WalletsService } from './wallets.service';

@Module({
  controllers: [WalletsController],
  providers: [PinService, PinsRepository, WalletsRepository, WalletsService],
  exports: [PinService, WalletsRepository],
})
export class WalletsModule {}
