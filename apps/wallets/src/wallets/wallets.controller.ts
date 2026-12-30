import { Controller } from '@nestjs/common';
import { GrpcMethod } from '@nestjs/microservices';
import type {
  FundTestAccountRequest,
  ListTransactionsRequest,
  Message,
  ProvisionWalletRequest,
  SetPinRequest,
  TransferRequest,
} from 'libs/common/contracts';
import { LedgerService } from '../ledger/ledger.service';
import { PinService } from './pin.service';
import { WalletsService } from './wallets.service';

@Controller()
export class WalletsController {
  constructor(
    private readonly wallets: WalletsService,
    private readonly pins: PinService,
    private readonly ledger: LedgerService,
  ) {}

  @GrpcMethod('WalletService', 'ProvisionWallet')
  provisionWallet(data: ProvisionWalletRequest) {
    return this.wallets.provision(data);
  }

  @GrpcMethod('WalletService', 'GetWallet')
  getWallet(data: { userId: string }) {
    return this.wallets.get(data.userId);
  }

  @GrpcMethod('WalletService', 'SetPin')
  async setPin(data: SetPinRequest): Promise<Message> {
    await this.pins.set(data);
    return { message: 'Transaction PIN saved' };
  }

  @GrpcMethod('WalletService', 'ResolveAccount')
  resolveAccount(data: { accountNumber: string }) {
    return this.wallets.resolve(data.accountNumber);
  }

  @GrpcMethod('WalletService', 'Transfer')
  transfer(data: TransferRequest) {
    return this.ledger.transfer(data);
  }

  @GrpcMethod('WalletService', 'ListTransactions')
  listTransactions(data: ListTransactionsRequest) {
    return this.ledger.list(data);
  }

  @GrpcMethod('WalletService', 'FundTestAccount')
  fundTestAccount(data: FundTestAccountRequest) {
    return this.ledger.fundTestAccount(data);
  }
}
