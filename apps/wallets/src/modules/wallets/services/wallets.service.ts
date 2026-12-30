import { randomInt } from 'crypto';
import { status } from '@grpc/grpc-js';
import { Injectable } from '@nestjs/common';
import { rpcError } from 'libs/common/errors';
import type { RequestOf } from 'libs/contracts/message';
import type {
  ResolvedAccount,
  walletMessages,
  WalletView,
} from 'libs/contracts/wallets';
import { formatMoney } from '../../../common/money';
import {
  WalletsRepository,
  type WalletWithAccounts,
} from '../repositories/wallets.repository';

/** Ten digits starting 30. Internal to this bank, not a NUBAN. */
const newAccountNumber = () => `30${String(randomInt(1e8)).padStart(8, '0')}`;

@Injectable()
export class WalletsService {
  constructor(private readonly wallets: WalletsRepository) {}

  /** Safe to repeat: the outbox delivers at least once. */
  async provision(
    request: RequestOf<typeof walletMessages.provision>,
  ): Promise<WalletView> {
    for (let attempt = 0; attempt < 5; attempt++) {
      const wallet =
        (await this.wallets.findByUser(request.userId)) ??
        (await this.wallets.create(
          request.userId,
          request.holderName || 'Account holder',
          newAccountNumber(),
        ));
      if (wallet) return this.view(wallet);
      // Someone else just created it, or the number is taken: look again.
    }
    throw rpcError(status.UNAVAILABLE, 'Could not create the wallet. Retry.');
  }

  async get(userId: string): Promise<WalletView> {
    const wallet = await this.wallets.findByUser(userId);
    if (!wallet) throw rpcError(status.NOT_FOUND, 'Wallet not found');
    return this.view(wallet);
  }

  async resolve(accountNumber: string): Promise<ResolvedAccount> {
    const account = await this.wallets.findAccount(accountNumber);
    if (!account) {
      throw rpcError(status.NOT_FOUND, 'No account has that number');
    }
    return {
      accountNumber,
      holderName: account.wallet.holderName,
      currency: account.currency,
    };
  }

  private view(wallet: WalletWithAccounts): WalletView {
    return {
      id: wallet.id,
      holderName: wallet.holderName,
      pinSet: wallet.pinHash !== null,
      accounts: wallet.accounts.map((account) => ({
        id: account.id,
        type: account.type,
        currency: account.currency,
        balance: formatMoney(account.balance, account.type),
        accountNumber: account.accountNumber ?? '',
      })),
    };
  }
}
