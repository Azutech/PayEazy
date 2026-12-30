import { Body, Controller, Get, Param, Put } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { redisCall } from 'libs/common/redis';
import { ZodPipe } from 'libs/common/zod.pipe';
import {
  accountNumber,
  setPinSchema,
  walletMessages,
} from 'libs/contracts/wallets';
import type { z } from 'zod';
import { UserId } from '../../auth/guards/auth.guard';
import { WalletsRedis } from '../../../infrastructure/clients/clients.module';

@Controller()
export class WalletsController {
  constructor(private readonly redis: WalletsRedis) {}

  @Get('wallet')
  show(@UserId() userId: string) {
    return redisCall(this.redis.client, walletMessages.get, { userId });
  }

  @Put('wallet/pin')
  setPin(
    @UserId() userId: string,
    @Body(new ZodPipe(setPinSchema)) body: z.output<typeof setPinSchema>,
  ) {
    return redisCall(this.redis.client, walletMessages.setPin, {
      ...body,
      userId,
    });
  }

  /** Name enquiry. Limited, because it maps numbers to people. */
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Get('accounts/:accountNumber')
  resolveAccount(
    @Param('accountNumber', new ZodPipe(accountNumber)) number: string,
  ) {
    return redisCall(this.redis.client, walletMessages.resolveAccount, {
      accountNumber: number,
    });
  }
}
