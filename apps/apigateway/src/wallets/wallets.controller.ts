import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Headers,
  Param,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { grpcCall } from 'libs/common/grpc';
import { UserId } from '../common/auth.guard';
import { Services } from '../common/clients';
import {
  AccountNumberDto,
  ListTransactionsDto,
  SetPinDto,
  TransferDto,
} from './wallets.dto';

@Controller()
export class WalletsController {
  constructor(private readonly services: Services) {}

  @Get('wallet')
  wallet(@UserId() userId: string) {
    return grpcCall(this.services.wallets.getWallet, { userId });
  }

  @Put('wallet/pin')
  setPin(@UserId() userId: string, @Body() body: SetPinDto) {
    const { pin, currentPin = '' } = body;
    return grpcCall(this.services.wallets.setPin, { userId, pin, currentPin });
  }

  /** Name enquiry. Limited, because it maps numbers to people. */
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Get('accounts/:accountNumber')
  resolveAccount(@Param() { accountNumber }: AccountNumberDto) {
    return grpcCall(this.services.wallets.resolveAccount, { accountNumber });
  }

  @Post('transfers')
  transfer(
    @UserId() userId: string,
    @Headers('idempotency-key') idempotencyKey: string | undefined,
    @Body() body: TransferDto,
  ) {
    if (!idempotencyKey || !/^[\w-]{8,64}$/.test(idempotencyKey)) {
      throw new BadRequestException(
        'Send an Idempotency-Key header of 8 to 64 letters, digits, - or _',
      );
    }
    return grpcCall(this.services.wallets.transfer, {
      userId,
      toAccountNumber: body.toAccountNumber,
      amount: body.amount,
      narration: body.narration ?? '',
      pin: body.pin,
      idempotencyKey,
    });
  }

  @Get('transactions')
  transactions(@UserId() userId: string, @Query() query: ListTransactionsDto) {
    return grpcCall(this.services.wallets.listTransactions, {
      userId,
      currency: query.currency ?? 'NGN',
      cursor: query.cursor ?? '',
      limit: query.limit ?? 20,
    });
  }
}
