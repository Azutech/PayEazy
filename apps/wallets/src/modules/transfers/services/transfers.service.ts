import { createHash } from 'crypto';
import { status } from '@grpc/grpc-js';
import { Injectable } from '@nestjs/common';
import { rpcError } from 'libs/common/errors';
import { NotificationsPublisher } from 'libs/notifications/publisher/notifications.publisher';
import type { RequestOf } from 'libs/contracts/message';
import type {
  TransactionPage,
  TransactionView,
  transferMessages,
} from 'libs/contracts/transfers';
import { normalizeAmount } from '../../../common/money';
import { PinService } from '../../wallets/services/pin.service';
import { WalletsRepository } from '../../wallets/repositories/wallets.repository';
import {
  type LedgerLine,
  LedgerRepository,
  type Posting,
} from '../repositories/ledger.repository';
import { toTransactionView } from '../mappers/transaction.mapper';

type TransferRequest = RequestOf<typeof transferMessages.create>;
type ListRequest = RequestOf<typeof transferMessages.list>;
type FundRequest = RequestOf<typeof transferMessages.fundTestAccount>;

@Injectable()
export class TransfersService {
  constructor(
    private readonly ledger: LedgerRepository,
    private readonly wallets: WalletsRepository,
    private readonly pins: PinService,
    private readonly notifications: NotificationsPublisher,
  ) {}

  async transfer(request: TransferRequest): Promise<TransactionView> {
    const wallet = await this.wallets.findByUser(request.userId);
    if (!wallet) throw rpcError(status.NOT_FOUND, 'Wallet not found');
    const source = wallet.accounts.find(({ currency }) => currency === 'NGN')!;
    const target = await this.accountOf(request.toAccountNumber);
    if (target.id === source.id) {
      throw rpcError(
        status.INVALID_ARGUMENT,
        'You cannot transfer to the same account',
      );
    }
    await this.pins.verify(wallet.id, request.pin);

    return this.post(
      {
        type: 'TRANSFER',
        initiatorId: request.userId,
        idempotencyKey: request.idempotencyKey,
        narration: request.narration,
        amount: request.amount,
        from: { accountId: source.id, name: wallet.holderName },
        to: { accountId: target.id, name: target.wallet.holderName },
      },
      source.id,
    );
  }

  async fundTestAccount(request: FundRequest): Promise<TransactionView> {
    if (process.env.ALLOW_TEST_FUNDING !== 'true') {
      throw rpcError(status.PERMISSION_DENIED, 'Test funding is switched off');
    }
    const account = await this.accountOf(request.accountNumber);
    return this.post(
      {
        type: 'TEST_FUNDING',
        initiatorId: 'test-funding',
        idempotencyKey: request.idempotencyKey,
        narration: 'Test money',
        amount: request.amount,
        from: this.ledger.testFunding,
        to: { accountId: account.id, name: account.wallet.holderName },
      },
      account.id,
    );
  }

  async list(request: ListRequest): Promise<TransactionPage> {
    const { userId, currency, limit, cursor } = request;
    // One more than asked for, to learn whether there is another page.
    const lines = await this.ledger.findPage(
      userId,
      currency,
      limit + 1,
      cursor,
    );
    const page = lines.slice(0, limit);
    return {
      items: page.map(toTransactionView),
      nextCursor: lines.length > limit ? String(page[page.length - 1].id) : '',
    };
  }

  /** Posts once per idempotency key, and returns the viewer's side of it. */
  private async post(
    request: Omit<Posting, 'requestHash'>,
    viewerAccountId: string,
  ): Promise<TransactionView> {
    const posting = { ...request, requestHash: this.fingerprint(request) };
    const viewed = (lines: LedgerLine[]) =>
      toTransactionView(
        lines.find(({ accountId }) => accountId === viewerAccountId)!,
      );

    const earlier = await this.findEarlier(posting);
    if (earlier) return viewed(earlier);

    const result = await this.ledger.post(posting);
    if (result.status === 'posted') {
      this.notifyCustomers(result.lines);
      return viewed(result.lines);
    }
    if (result.status === 'insufficient-funds') {
      throw rpcError(
        status.FAILED_PRECONDITION,
        'Your balance is too low for this transfer',
      );
    }
    // The same request got there first, between the look-up and the post.
    const winner = await this.findEarlier(posting);
    if (winner) return viewed(winner);
    throw rpcError(status.ABORTED, 'The transfer was not made. Try again.');
  }

  private notifyCustomers(lines: LedgerLine[]): void {
    for (const line of lines) {
      const userId = line.account.wallet?.userId;
      if (!userId) continue; // the bank's own account
      this.notifications.transaction({
        userId,
        transaction: toTransactionView(line),
      });
    }
  }

  /** What a request with this key already did, if anything. */
  private async findEarlier(posting: Posting): Promise<LedgerLine[] | null> {
    const lines = await this.ledger.findPosted(
      posting.initiatorId,
      posting.idempotencyKey,
    );
    if (lines.length === 0) return null;
    if (lines[0].transaction.requestHash !== posting.requestHash) {
      throw rpcError(
        status.ALREADY_EXISTS,
        'That idempotency key was already used for a different request',
      );
    }
    return lines;
  }

  private fingerprint(request: Omit<Posting, 'requestHash'>): string {
    const { type, from, to, amount, narration } = request;
    return createHash('sha256')
      .update(
        JSON.stringify([
          type,
          from.accountId,
          to.accountId,
          normalizeAmount(amount),
          narration,
        ]),
      )
      .digest('hex');
  }

  private async accountOf(accountNumber: string) {
    const account = await this.wallets.findAccount(accountNumber);
    if (!account) {
      throw rpcError(status.NOT_FOUND, 'No account has that number');
    }
    return account;
  }
}
