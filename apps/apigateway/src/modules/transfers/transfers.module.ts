import { Module } from '@nestjs/common';
import { TransfersController } from './controllers/transfers.controller';

@Module({ controllers: [TransfersController] })
export class TransfersModule {}
