import { randomBytes } from 'crypto';
import { Injectable } from '@nestjs/common';
import { Prisma } from '@wallet-bank/wallets-db';
import { PrismaService } from '../../../infrastructure/database/prisma.service';

const CLEARING_NGN = 'system-clearing-NGN';

const include = {
  transaction: true,
  account: { include: { wallet: true } },
} satisfies Prisma.LedgerEntryInclude;

/** One side of a transaction, with the account it belongs to. */
export type LedgerLine = Prisma.LedgerEntryGetPayload<{
  include: typeof include;
}>;

export interface Party {
  accountId: string;
  name: string;
}

export interface Posting {
  type: 'TRANSFER' | 'TEST_FUNDING';
  initiatorId: string;
  idempotencyKey: string;
  requestHash: string;
  narration: string;
  /** A positive decimal string. */
  amount: string;
  from: Party;
  to: Party;
}

export type PostResult =
  | { status: 'posted'; lines: LedgerLine[] }
  | { status: 'duplicate' }
  | { status: 'insufficient-funds' };

class InsufficientFunds extends Error {}

@Injectable()
export class LedgerRepository {
  /** Where test money comes from. May go below zero. */
  readonly testFunding: Party = {
    accountId: CLEARING_NGN,
    name: 'Test funding',
  };

  constructor(private readonly prisma: PrismaService) {}

  findPosted(
    initiatorId: string,
    idempotencyKey: string,
  ): Promise<LedgerLine[]> {
    return this.prisma.ledgerEntry.findMany({
      where: { transaction: { initiatorId, idempotencyKey } },
      include,
    });
  }

  /** Newest first. */
  findPage(
    userId: string,
    currency: string,
    limit: number,
    before?: string,
  ): Promise<LedgerLine[]> {
    return this.prisma.ledgerEntry.findMany({
      where: {
        account: { currency, wallet: { userId } },
        ...(before && { id: { lt: BigInt(before) } }),
      },
      include,
      orderBy: { id: 'desc' },
      take: limit,
    });
  }

  /** The only code that moves money. All of it happens, or none does. */
  async post(posting: Posting): Promise<PostResult> {
    try {
      const lines = await this.prisma.$transaction((tx) =>
        this.write(tx, posting),
      );
      return { status: 'posted', lines };
    } catch (error) {
      if (error instanceof InsufficientFunds) {
        return { status: 'insufficient-funds' };
      }
      const isDuplicate =
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002';
      if (isDuplicate) return { status: 'duplicate' };
      throw error;
    }
  }

  private async write(
    tx: Prisma.TransactionClient,
    posting: Posting,
  ): Promise<LedgerLine[]> {
    const amount = new Prisma.Decimal(posting.amount);
    // The unique key makes a concurrent duplicate wait here, then fail.
    const transaction = await tx.ledgerTransaction.create({
      data: {
        reference: `WB-${randomBytes(6).toString('hex').toUpperCase()}`,
        type: posting.type,
        narration: posting.narration,
        initiatorId: posting.initiatorId,
        idempotencyKey: posting.idempotencyKey,
        requestHash: posting.requestHash,
      },
    });
    // Lock both rows in id order, so opposite transfers cannot deadlock.
    const ids = [posting.from.accountId, posting.to.accountId];
    const locked = await tx.$queryRaw<
      { id: string; balance: Prisma.Decimal; isSystem: boolean }[]
    >`SELECT "id", "balance", "isSystem" FROM "Account"
      WHERE "id" IN (${Prisma.join(ids)}) ORDER BY "id" FOR UPDATE`;
    const from = locked.find(({ id }) => id === posting.from.accountId)!;
    const to = locked.find(({ id }) => id === posting.to.accountId)!;

    const fromBalance = new Prisma.Decimal(from.balance).minus(amount);
    const toBalance = new Prisma.Decimal(to.balance).plus(amount);
    if (!from.isSystem && fromBalance.lt(0)) throw new InsufficientFunds();

    await tx.account.update({
      where: { id: from.id },
      data: { balance: fromBalance },
    });
    await tx.account.update({
      where: { id: to.id },
      data: { balance: toBalance },
    });
    await tx.ledgerEntry.createMany({
      data: [
        {
          transactionId: transaction.id,
          accountId: from.id,
          amount: amount.negated(),
          balanceAfter: fromBalance,
          counterpartyName: posting.to.name,
        },
        {
          transactionId: transaction.id,
          accountId: to.id,
          amount,
          balanceAfter: toBalance,
          counterpartyName: posting.from.name,
        },
      ],
    });
    return tx.ledgerEntry.findMany({
      where: { transactionId: transaction.id },
      include,
    });
  }
}
