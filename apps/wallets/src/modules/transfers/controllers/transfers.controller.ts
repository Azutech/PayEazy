import { Controller } from '@nestjs/common';
import { MessagePattern, Payload, Transport } from '@nestjs/microservices';
import { ZodPipe } from 'libs/common/zod.pipe';
import type { RequestOf } from 'libs/contracts/message';
import { transferMessages as messages } from 'libs/contracts/transfers';
import { TransfersService } from '../services/transfers.service';

@Controller()
export class TransfersController {
  constructor(private readonly transfers: TransfersService) {}

  @MessagePattern(messages.create.pattern, Transport.REDIS)
  create(
    @Payload(new ZodPipe(messages.create.request))
    data: RequestOf<typeof messages.create>,
  ) {
    return this.transfers.transfer(data);
  }

  @MessagePattern(messages.list.pattern, Transport.REDIS)
  list(
    @Payload(new ZodPipe(messages.list.request))
    data: RequestOf<typeof messages.list>,
  ) {
    return this.transfers.list(data);
  }

  @MessagePattern(messages.fundTestAccount.pattern, Transport.REDIS)
  fundTestAccount(
    @Payload(new ZodPipe(messages.fundTestAccount.request))
    data: RequestOf<typeof messages.fundTestAccount>,
  ) {
    return this.transfers.fundTestAccount(data);
  }
}
