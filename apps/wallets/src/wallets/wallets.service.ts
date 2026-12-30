import { randomInt } from 'crypto';
import { status } from '@grpc/grpc-js';
import { Injectable } from '@nestjs/common';
import { Prisma } from '@wallet-bank/wallets-db';
import {
  ProvisionWalletRequest,
  ResolvedAccount,
  WalletView,
} from 'libs/common/contracts';
import { rpcError } from 'libs/common/grpc';
import { PrismaService } from '../database/prisma.service';
import { formatMoney } from '../ledger/money';

const include = {
  accounts: { orderBy: { type: 'desc' } }, // FIAT before CRYPTO
} satisfies Prisma.WalletInclude;

type WalletWithAccounts = Prisma.WalletGetPayload<{ include: typeof include }>;

/** Ten digits starting 30. Internal to this bank, not a NUBAN. */
const newAccountNumber = () => `30${String(randomInt(1e8)).padStart(8, '0')}`;

@Injectable()
export class WalletsService {
  constructor(private readonly prisma: PrismaService) {}

  /** Safe to repeat: the outbox delivers at least once. */
  async provision(request: ProvisionWalletRequest): Promise<WalletView> {
    if (!request.userId) {
      throw rpcError(status.INVALID_ARGUMENT, 'userId is required');
    }
    for (let attempt = 0; attempt < 5; attempt++) {
      const existing = await this.find(request.userId);
      if (existing) return this.view(existing);
      try {
        const wallet = await this.prisma.wallet.create({
          data: {
            userId: request.userId,
            holderName: request.holderName || 'Account holder',
            accounts: {
              create: [
                {
                  type: 'FIAT',
                  currency: 'NGN',
                  accountNumber: newAccountNumber(),
                },
                { type: 'CRYPTO', currency: 'ETH' },
              ],
            },
          },
          include,
        });
        return this.view(wallet);
      } catch (error) {
        // Someone else created it, or the account number is taken: look again.
        const duplicate =
          error instanceof Prisma.PrismaClientKnownRequestError &&
          error.code === 'P2002';
        if (!duplicate) throw error;
      }
    }
    throw rpcError(status.UNAVAILABLE, 'Could not create the wallet. Retry.');
  }

  async get(userId: string): Promise<WalletView> {
    const wallet = await this.find(userId);
    if (!wallet) throw rpcError(status.NOT_FOUND, 'Wallet not found');
    return this.view(wallet);
  }

  async resolve(accountNumber: string): Promise<ResolvedAccount> {
    const account = await this.prisma.account.findUnique({
      where: { accountNumber },
      include: { wallet: true },
    });
    if (!account?.wallet) {
      throw rpcError(status.NOT_FOUND, 'No account has that number');
    }
    return {
      accountNumber,
      holderName: account.wallet.holderName,
      currency: account.currency,
    };
  }

  private find(userId: string) {
    return this.prisma.wallet.findUnique({ where: { userId }, include });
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
