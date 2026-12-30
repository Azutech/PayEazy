import { randomInt } from 'crypto';

/** bcrypt ignores everything after 72 bytes, so longer passwords are refused. */
export function validatePassword(password: string): boolean {
  return (
    /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[\W_]).{12,}$/s.test(password) &&
    Buffer.byteLength(password) <= 72
  );
}

/** Six digits, 100000 to 999999. */
export const generateSecureCode = (): string =>
  String(randomInt(100_000, 1_000_000));

export const normalizeEmail = (email: string): string =>
  email.trim().toLowerCase();
