// The jobs behind each notification, and the event browsers receive.
import { z } from 'zod';
import type { TransactionView } from 'libs/contracts/transfers';

export const VERIFICATION_CODE = 'verification-code';
export const TRANSACTION = 'transaction';

const transaction: z.ZodType<TransactionView> = z.strictObject({
  id: z.string(),
  reference: z.string(),
  type: z.string(),
  amount: z.string(),
  currency: z.string(),
  balanceAfter: z.string(),
  counterpartyName: z.string(),
  narration: z.string(),
  createdAt: z.string(),
});

/** Has no code in it: the worker makes the code, so Redis never holds one. */
export const verificationCodeJob = z.strictObject({ userId: z.uuid() });
export type VerificationCodeJob = z.output<typeof verificationCodeJob>;

export const transactionJob = z.strictObject({
  userId: z.uuid(),
  transaction,
});
export type TransactionJob = z.output<typeof transactionJob>;

/** What a signed-in browser hears on its socket, by event name. */
export interface LiveEvents {
  [TRANSACTION]: (transaction: TransactionView) => void;
}
