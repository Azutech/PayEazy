import { Module } from '@nestjs/common';
import { WalletsController } from './controllers/wallets.controller';

@Module({ controllers: [WalletsController] })
export class WalletsModule {}
