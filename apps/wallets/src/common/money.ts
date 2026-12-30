import { Prisma } from '@wallet-bank/wallets-db';

/** Two decimals for fiat, full precision for crypto. */
export const formatMoney = (amount: Prisma.Decimal, type: string): string =>
  type === 'FIAT' ? amount.toFixed(2) : amount.toFixed();

/** One spelling per amount, so "5" and "5.00" count as the same request. */
export const normalizeAmount = (amount: string): string =>
  new Prisma.Decimal(amount).toFixed();
