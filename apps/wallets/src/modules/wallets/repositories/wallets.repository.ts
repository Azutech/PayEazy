import { Injectable } from '@nestjs/common';
import { Prisma } from '@wallet-bank/wallets-db';
import { PrismaService } from '../../../infrastructure/database/prisma.service';

const include = {
  accounts: { orderBy: { type: 'desc' } }, // FIAT before CRYPTO
} satisfies Prisma.WalletInclude;

export type WalletWithAccounts = Prisma.WalletGetPayload<{
  include: typeof include;
}>;

@Injectable()
export class WalletsRepository {
  constructor(private readonly prisma: PrismaService) {}

  findByUser(userId: string): Promise<WalletWithAccounts | null> {
    return this.prisma.wallet.findUnique({ where: { userId }, include });
  }

  /** A customer's account and who holds it. Null for the bank's own accounts. */
  async findAccount(accountNumber: string) {
    const account = await this.prisma.account.findUnique({
      where: { accountNumber },
      include: { wallet: true },
    });
    return account?.wallet ? { ...account, wallet: account.wallet } : null;
  }

  /** Null if the user already has a wallet or the account number is taken. */
  async create(
    userId: string,
    holderName: string,
    accountNumber: string,
  ): Promise<WalletWithAccounts | null> {
    try {
      return await this.prisma.wallet.create({
        data: {
          userId,
          holderName,
          accounts: {
            create: [
              { type: 'FIAT', currency: 'NGN', accountNumber },
              { type: 'CRYPTO', currency: 'ETH' },
            ],
          },
        },
        include,
      });
    } catch (error) {
      const isTaken =
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002';
      if (isTaken) return null;
      throw error;
    }
  }
}
