import { Prisma } from '@wallet-bank/wallets-db';

/** Two decimals for fiat, full precision for crypto. */
export const formatMoney = (amount: Prisma.Decimal, type: string): string =>
  type === 'FIAT' ? amount.toFixed(2) : amount.toFixed();

/** Parses a positive fiat amount such as "1500" or "1500.50", else null. */
export function parseFiat(amount: string): Prisma.Decimal | null {
  if (!/^\d{1,12}(\.\d{1,2})?$/.test(amount)) return null;
  const value = new Prisma.Decimal(amount);
  return value.gt(0) ? value : null;
}
