// Travels over gRPC. The wire format is in proto/user.proto.
import { z } from 'zod';
import type { GrpcMethodCall } from '../common/grpc';
import type { Acknowledgement } from './message';

/** Returns the number in E.164 form (Nigeria by default), or null if invalid. */
export function normalizePhoneNumber(phone: string): string | null {
  const cleaned = phone.replace(/[\s\-().]/g, '');
  let normalized = cleaned;
  if (cleaned.startsWith('0')) normalized = '+234' + cleaned.slice(1);
  else if (cleaned.startsWith('234')) normalized = '+' + cleaned;
  else if (!cleaned.startsWith('+')) normalized = '+234' + cleaned;
  return /^\+[1-9]\d{9,14}$/.test(normalized) ? normalized : null;
}

const email = z
  .string()
  .trim()
  .toLowerCase()
  .max(254)
  .pipe(z.email('must be a valid email address'));

const name = z.string().trim().min(1, 'must not be empty').max(60);

const phoneNumber = z
  .string()
  .max(30)
  .transform((value, context) => {
    const normalized = normalizePhoneNumber(value);
    if (normalized) return normalized;
    context.addIssue({ code: 'custom', message: 'is not a valid number' });
    return z.NEVER;
  });

// bcrypt ignores everything after 72 bytes, so longer passwords are refused.
const newPassword = z
  .string()
  .refine(
    (value) =>
      /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[\W_]).{12,}$/s.test(value) &&
      Buffer.byteLength(value) <= 72,
    'must be 12 to 72 characters, with upper and lower case letters, a number and a symbol',
  );

export const registerSchema = z.strictObject({
  firstName: name,
  lastName: name,
  email,
  phoneNumber,
  password: newPassword,
});

export const loginSchema = z.strictObject({
  email,
  password: z.string().min(1, 'must not be empty').max(200),
});

export const emailSchema = z.strictObject({ email });

export const verificationSchema = z.strictObject({
  email,
  code: z.string().regex(/^\d{6}$/, 'must be 6 digits'),
});

export const refreshSchema = z.strictObject({
  refreshToken: z.string().min(1, 'must not be empty').max(100),
});

export type RegisterRequest = z.output<typeof registerSchema>;
export type LoginRequest = z.output<typeof loginSchema>;
export type EmailRequest = z.output<typeof emailSchema>;
export type VerificationRequest = z.output<typeof verificationSchema>;
export type RefreshRequest = z.output<typeof refreshSchema>;

export interface Session {
  accessToken: string;
  refreshToken: string;
  /** Seconds until accessToken expires. */
  expiresIn: number;
}

export interface AuthGrpcClient {
  register: GrpcMethodCall<RegisterRequest, Acknowledgement>;
  resendVerification: GrpcMethodCall<EmailRequest, Acknowledgement>;
  verification: GrpcMethodCall<VerificationRequest, Acknowledgement>;
  login: GrpcMethodCall<LoginRequest, Session>;
  refresh: GrpcMethodCall<RefreshRequest, Session>;
  logout: GrpcMethodCall<RefreshRequest, Acknowledgement>;
}
