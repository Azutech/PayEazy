import { Prisma } from '@wallet-bank/wallets-db';

/** Two decimals for fiat, full precision for crypto. */
export const formatMoney = (amount: Prisma.Decimal, type: string): string =>
  type === 'FIAT' ? amount.toFixed(2) : amount.toFixed();
