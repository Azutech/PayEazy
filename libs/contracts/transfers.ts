// Travels over Redis. Amounts are decimal strings, never floating point.
import { z } from 'zod';
import { defineMessage } from './message';
import { accountNumber, pin } from './wallets';

const amount = z
  .string('must be a string such as "1500.00"') // a number has lost precision
  .regex(
    /^(?=.*[1-9])\d{1,12}(\.\d{1,2})?$/,
    'must be a positive amount such as "1500.00"',
  );

const IDEMPOTENCY_HELP =
  'Send an Idempotency-Key header of 8 to 64 letters, digits, - or _';
export const idempotencyKey = z
  .string(IDEMPOTENCY_HELP)
  .regex(/^[\w-]{8,64}$/, IDEMPOTENCY_HELP);

export const transferSchema = z.strictObject({
  toAccountNumber: accountNumber,
  amount,
  narration: z.string().trim().max(80).default(''),
  pin,
});

export const listTransactionsSchema = z.strictObject({
  currency: z.enum(['NGN', 'ETH']).default('NGN'),
  cursor: z
    .string()
    .regex(/^\d{1,18}$/, 'is not valid')
    .optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export type TransferBody = z.output<typeof transferSchema>;
export type ListTransactionsQuery = z.output<typeof listTransactionsSchema>;

/** One ledger line as its account holder sees it. */
export interface TransactionView {
  id: string;
  reference: string;
  type: string;
  /** Signed: negative is money out. */
  amount: string;
  currency: string;
  balanceAfter: string;
  counterpartyName: string;
  narration: string;
  createdAt: string;
}

export interface TransactionPage {
  items: TransactionView[];
  /** Empty on the last page. */
  nextCursor: string;
}

export const transferMessages = {
  create: defineMessage<TransactionView>()(
    'transfers.create',
    transferSchema.extend({ userId: z.uuid(), idempotencyKey }),
  ),
  list: defineMessage<TransactionPage>()(
    'transfers.list',
    listTransactionsSchema.extend({ userId: z.uuid() }),
  ),
  /** Test money. Refused unless ALLOW_TEST_FUNDING=true. */
  fundTestAccount: defineMessage<TransactionView>()(
    'transfers.fund-test-account',
    z.strictObject({ accountNumber, amount, idempotencyKey }),
  ),
};
