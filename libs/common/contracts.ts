// TypeScript side of libs/proto. Keep the two in step.
import { GrpcMethodCall } from './grpc';

export interface Message {
  message: string;
}

export interface UserProfile {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  phoneNumber: string;
}

export interface Session {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

export interface RegisterRequest {
  firstName: string;
  lastName: string;
  email: string;
  password: string;
  phoneNumber: string;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface VerificationRequest {
  email: string;
  code: string;
}

export interface UserServiceClient {
  register: GrpcMethodCall<RegisterRequest, Message>;
  resendVerification: GrpcMethodCall<{ email: string }, Message>;
  verification: GrpcMethodCall<VerificationRequest, Message>;
  login: GrpcMethodCall<LoginRequest, Session>;
  refresh: GrpcMethodCall<{ refreshToken: string }, Session>;
  logout: GrpcMethodCall<{ refreshToken: string }, Message>;
  profile: GrpcMethodCall<{ userId: string }, UserProfile>;
}

export interface AccountView {
  id: string;
  type: string;
  currency: string;
  balance: string;
  accountNumber: string;
}

export interface WalletView {
  id: string;
  holderName: string;
  pinSet: boolean;
  accounts: AccountView[];
}

export interface ResolvedAccount {
  accountNumber: string;
  holderName: string;
  currency: string;
}

export interface TransactionView {
  id: string;
  reference: string;
  type: string;
  amount: string;
  currency: string;
  balanceAfter: string;
  counterpartyName: string;
  narration: string;
  createdAt: string;
}

export interface TransferRequest {
  userId: string;
  toAccountNumber: string;
  amount: string;
  narration: string;
  pin: string;
  idempotencyKey: string;
}

export interface SetPinRequest {
  userId: string;
  pin: string;
  currentPin: string;
}

export interface ListTransactionsRequest {
  userId: string;
  currency: string;
  cursor: string;
  limit: number;
}

export interface TransactionPage {
  items: TransactionView[];
  nextCursor: string;
}

export interface FundTestAccountRequest {
  accountNumber: string;
  amount: string;
  idempotencyKey: string;
}

export interface ProvisionWalletRequest {
  userId: string;
  holderName: string;
}

export interface WalletServiceClient {
  provisionWallet: GrpcMethodCall<ProvisionWalletRequest, WalletView>;
  getWallet: GrpcMethodCall<{ userId: string }, WalletView>;
  setPin: GrpcMethodCall<SetPinRequest, Message>;
  resolveAccount: GrpcMethodCall<{ accountNumber: string }, ResolvedAccount>;
  transfer: GrpcMethodCall<TransferRequest, TransactionView>;
  listTransactions: GrpcMethodCall<ListTransactionsRequest, TransactionPage>;
  fundTestAccount: GrpcMethodCall<FundTestAccountRequest, TransactionView>;
}

export interface HealthClient {
  check: GrpcMethodCall<{ service?: string }, { status: string }>;
}
