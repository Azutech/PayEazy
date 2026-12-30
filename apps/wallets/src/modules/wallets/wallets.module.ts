import { Module } from '@nestjs/common';
import { PinService } from './services/pin.service';
import { PinsRepository } from './repositories/pins.repository';
import { WalletsController } from './controllers/wallets.controller';
import { WalletsRepository } from './repositories/wallets.repository';
import { WalletsService } from './services/wallets.service';

@Module({
  controllers: [WalletsController],
  providers: [PinService, PinsRepository, WalletsRepository, WalletsService],
  exports: [PinService, WalletsRepository],
})
export class WalletsModule {}
