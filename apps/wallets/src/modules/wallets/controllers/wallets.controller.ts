import { Controller } from '@nestjs/common';
import {
  GrpcMethod,
  MessagePattern,
  Payload,
  Transport,
} from '@nestjs/microservices';
import { ZodPipe } from 'libs/common/zod.pipe';
import { type OwnerRequest, ownerSchema } from 'libs/contracts/dashboard';
import type { Acknowledgement, RequestOf } from 'libs/contracts/message';
import { walletMessages as messages } from 'libs/contracts/wallets';
import { PinService } from '../services/pin.service';
import { WalletsService } from '../services/wallets.service';

@Controller()
export class WalletsController {
  constructor(
    private readonly wallets: WalletsService,
    private readonly pins: PinService,
  ) {}

  /** For the dashboard. Everything else arrives over Redis. */
  @GrpcMethod('WalletService', 'GetWallet')
  getForDashboard(@Payload(new ZodPipe(ownerSchema)) data: OwnerRequest) {
    return this.wallets.get(data.userId);
  }

  @MessagePattern(messages.ping.pattern, Transport.REDIS)
  ping(): Acknowledgement {
    return { message: 'pong' };
  }

  @MessagePattern(messages.get.pattern, Transport.REDIS)
  get(
    @Payload(new ZodPipe(messages.get.request))
    data: RequestOf<typeof messages.get>,
  ) {
    return this.wallets.get(data.userId);
  }

  @MessagePattern(messages.provision.pattern, Transport.REDIS)
  provision(
    @Payload(new ZodPipe(messages.provision.request))
    data: RequestOf<typeof messages.provision>,
  ) {
    return this.wallets.provision(data);
  }

  @MessagePattern(messages.setPin.pattern, Transport.REDIS)
  async setPin(
    @Payload(new ZodPipe(messages.setPin.request))
    data: RequestOf<typeof messages.setPin>,
  ): Promise<Acknowledgement> {
    await this.pins.set(data);
    return { message: 'Transaction PIN saved' };
  }

  @MessagePattern(messages.resolveAccount.pattern, Transport.REDIS)
  resolveAccount(
    @Payload(new ZodPipe(messages.resolveAccount.request))
    data: RequestOf<typeof messages.resolveAccount>,
  ) {
    return this.wallets.resolve(data.accountNumber);
  }
}
