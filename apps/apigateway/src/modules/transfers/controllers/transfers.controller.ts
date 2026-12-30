import { Body, Controller, Get, Headers, Post, Query } from '@nestjs/common';
import { redisCall } from 'libs/common/redis';
import { ZodPipe } from 'libs/common/zod.pipe';
import {
  idempotencyKey,
  type ListTransactionsQuery,
  listTransactionsSchema,
  type TransferBody,
  transferMessages,
  transferSchema,
} from 'libs/contracts/transfers';
import { UserId } from '../../auth/guards/auth.guard';
import { WalletsRedis } from '../../../infrastructure/clients/clients.module';

// @Headers() does not take pipes.
const keyPipe = new ZodPipe(idempotencyKey);

@Controller()
export class TransfersController {
  constructor(private readonly redis: WalletsRedis) {}

  @Post('transfers')
  create(
    @UserId() userId: string,
    @Headers('idempotency-key') key: string | undefined,
    @Body(new ZodPipe(transferSchema)) body: TransferBody,
  ) {
    return redisCall(this.redis.client, transferMessages.create, {
      ...body,
      userId,
      idempotencyKey: keyPipe.transform(key),
    });
  }

  @Get('transactions')
  list(
    @UserId() userId: string,
    @Query(new ZodPipe(listTransactionsSchema)) query: ListTransactionsQuery,
  ) {
    return redisCall(this.redis.client, transferMessages.list, {
      ...query,
      userId,
    });
  }
}
