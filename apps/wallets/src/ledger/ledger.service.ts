import { createHash, randomBytes } from 'crypto';
import { status } from '@grpc/grpc-js';
import { Injectable } from '@nestjs/common';
import { Prisma } from '@wallet-bank/wallets-db';
import {
  FundTestAccountRequest,
  ListTransactionsRequest,
  TransactionPage,
  TransactionView,
  TransferRequest,
} from 'libs/common/contracts';
import { rpcError } from 'libs/common/grpc';
import { PrismaService } from '../database/prisma.service';
import { PinService } from '../wallets/pin.service';
import { formatMoney, parseFiat } from './money';

const CLEARING_NGN = 'system-clearing-NGN';
const MAX_PAGE = 100;

type EntryWithDetails = Prisma.LedgerEntryGetPayload<{
  include: { transaction: true; account: true };
}>;

interface Posting {
  type: 'TRANSFER' | 'TEST_FUNDING';
  initiatorId: string;
  idempotencyKey: string;
  narration: string;
  amount: Prisma.Decimal;
  from: { accountId: string; name: string };
  to: { accountId: string; name: string };
  /** Whose ledger line to return. */
  viewer: string;
}

@Injectable()
export class LedgerService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly pins: PinService,
  ) {}

  async transfer(request: TransferRequest): Promise<TransactionView> {
    const amount = this.amountOf(request.amount);
    const wallet = await this.prisma.wallet.findUnique({
      where: { userId: request.userId },
      include: { accounts: { where: { currency: 'NGN' } } },
    });
    if (!wallet) throw rpcError(status.NOT_FOUND, 'Wallet not found');
    const source = wallet.accounts[0];
    const target = await this.prisma.account.findUnique({
      where: { accountNumber: request.toAccountNumber },
      include: { wallet: true },
    });
    if (!target?.wallet) {
      throw rpcError(status.NOT_FOUND, 'No account has that number');
    }
    if (target.id === source.id) {
      throw rpcError(
        status.INVALID_ARGUMENT,
        'You cannot transfer to the same account',
      );
    }
    await this.pins.verify(wallet.id, request.pin);

    return this.post({
      type: 'TRANSFER',
      initiatorId: request.userId,
      idempotencyKey: request.idempotencyKey,
      narration: request.narration,
      amount,
      from: { accountId: source.id, name: wallet.holderName },
      to: { accountId: target.id, name: target.wallet.holderName },
      viewer: source.id,
    });
  }

  async fundTestAccount(
    request: FundTestAccountRequest,
  ): Promise<TransactionView> {
    if (process.env.ALLOW_TEST_FUNDING !== 'true') {
      throw rpcError(status.PERMISSION_DENIED, 'Test funding is switched off');
    }
    const amount = this.amountOf(request.amount);
    const account = await this.prisma.account.findUnique({
      where: { accountNumber: request.accountNumber },
      include: { wallet: true },
    });
    if (!account?.wallet) {
      throw rpcError(status.NOT_FOUND, 'No account has that number');
    }
    return this.post({
      type: 'TEST_FUNDING',
      initiatorId: 'test-funding',
      idempotencyKey: request.idempotencyKey,
      narration: 'Test money',
      amount,
      from: { accountId: CLEARING_NGN, name: 'Test funding' },
      to: { accountId: account.id, name: account.wallet.holderName },
      viewer: account.id,
    });
  }

  async list(request: ListTransactionsRequest): Promise<TransactionPage> {
    if (request.cursor && !/^\d{1,18}$/.test(request.cursor)) {
      throw rpcError(status.INVALID_ARGUMENT, 'Cursor is not valid');
    }
    const limit = Math.min(Math.max(request.limit || 20, 1), MAX_PAGE);
    const entries = await this.prisma.ledgerEntry.findMany({
      where: {
        account: {
          currency: request.currency || 'NGN',
          wallet: { userId: request.userId },
        },
        ...(request.cursor && { id: { lt: BigInt(request.cursor) } }),
      },
      include: { transaction: true, account: true },
      orderBy: { id: 'desc' },
      take: limit + 1,
    });
    const page = entries.slice(0, limit);
    return {
      items: page.map((entry) => this.view(entry)),
      nextCursor:
        entries.length > limit ? String(page[page.length - 1].id) : '',
    };
  }

  /** The only code that moves money. */
  private async post(posting: Posting): Promise<TransactionView> {
    const requestHash = createHash('sha256')
      .update(
        JSON.stringify([
          posting.type,
          posting.from.accountId,
          posting.to.accountId,
          posting.amount.toFixed(),
          posting.narration,
        ]),
      )
      .digest('hex');

    const replay = await this.findReplay(posting, requestHash);
    if (replay) return replay;

    try {
      return await this.prisma.$transaction(async (tx) => {
        // The unique key makes a concurrent duplicate wait here, then fail.
        const transaction = await tx.ledgerTransaction.create({
          data: {
            reference: `WB-${randomBytes(6).toString('hex').toUpperCase()}`,
            type: posting.type,
            narration: posting.narration,
            initiatorId: posting.initiatorId,
            idempotencyKey: posting.idempotencyKey,
            requestHash,
          },
        });
        // Lock both rows in id order, so opposite transfers cannot deadlock.
        const ids = [posting.from.accountId, posting.to.accountId];
        const locked = await tx.$queryRaw<
          { id: string; balance: Prisma.Decimal; isSystem: boolean }[]
        >`SELECT "id", "balance", "isSystem" FROM "Account"
          WHERE "id" IN (${Prisma.join(ids)}) ORDER BY "id" FOR UPDATE`;
        const from = locked.find((a) => a.id === posting.from.accountId)!;
        const to = locked.find((a) => a.id === posting.to.accountId)!;

        const fromBalance = new Prisma.Decimal(from.balance).minus(
          posting.amount,
        );
        const toBalance = new Prisma.Decimal(to.balance).plus(posting.amount);
        if (!from.isSystem && fromBalance.lt(0)) {
          throw rpcError(
            status.FAILED_PRECONDITION,
            'Your balance is too low for this transfer',
          );
        }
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
              amount: posting.amount.negated(),
              balanceAfter: fromBalance,
              counterpartyName: posting.to.name,
            },
            {
              transactionId: transaction.id,
              accountId: to.id,
              amount: posting.amount,
              balanceAfter: toBalance,
              counterpartyName: posting.from.name,
            },
          ],
        });
        const entry = await tx.ledgerEntry.findFirstOrThrow({
          where: { transactionId: transaction.id, accountId: posting.viewer },
          include: { transaction: true, account: true },
        });
        return this.view(entry);
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        const winner = await this.findReplay(posting, requestHash);
        if (winner) return winner;
      }
      throw error;
    }
  }

  /** The original result of a request that already went through, if any. */
  private async findReplay(
    posting: Posting,
    requestHash: string,
  ): Promise<TransactionView | null> {
    const entry = await this.prisma.ledgerEntry.findFirst({
      where: {
        accountId: posting.viewer,
        transaction: {
          initiatorId: posting.initiatorId,
          idempotencyKey: posting.idempotencyKey,
        },
      },
      include: { transaction: true, account: true },
    });
    if (!entry) return null;
    if (entry.transaction.requestHash !== requestHash) {
      throw rpcError(
        status.ALREADY_EXISTS,
        'That idempotency key was already used for a different request',
      );
    }
    return this.view(entry);
  }

  private amountOf(text: string): Prisma.Decimal {
    const amount = parseFiat(text);
    if (!amount) throw rpcError(status.INVALID_ARGUMENT, 'Amount is not valid');
    return amount;
  }

  private view(entry: EntryWithDetails): TransactionView {
    const { transaction, account } = entry;
    return {
      id: String(entry.id),
      reference: transaction.reference,
      type: transaction.type,
      amount: formatMoney(entry.amount, account.type),
      currency: account.currency,
      balanceAfter: formatMoney(entry.balanceAfter, account.type),
      counterpartyName: entry.counterpartyName,
      narration: transaction.narration,
      createdAt: entry.createdAt.toISOString(),
    };
  }
}
