import type { TransactionView } from 'libs/contracts/transfers';
import { formatMoney } from '../common/money';
import type { LedgerLine } from './ledger.repository';

export function transactionView(line: LedgerLine): TransactionView {
  const { transaction, account } = line;
  return {
    id: String(line.id),
    reference: transaction.reference,
    type: transaction.type,
    amount: formatMoney(line.amount, account.type),
    currency: account.currency,
    balanceAfter: formatMoney(line.balanceAfter, account.type),
    counterpartyName: line.counterpartyName,
    narration: transaction.narration,
    createdAt: line.createdAt.toISOString(),
  };
}
