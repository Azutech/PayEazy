import { Prisma } from '@wallet-bank/wallets-db';
import type { TransactionView } from 'libs/contracts/transfers';
import { formatMoney } from '../common/money';

export type EntryWithDetails = Prisma.LedgerEntryGetPayload<{
  include: { transaction: true; account: true };
}>;

export function transactionView(entry: EntryWithDetails): TransactionView {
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
