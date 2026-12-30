// Travels over gRPC. The wire formats are in proto/user.proto and
// proto/wallet.proto.
import { z } from 'zod';
import type { GrpcMethodCall } from '../common/grpc';
import type { WalletView } from './wallets';

export const ownerSchema = z.strictObject({ userId: z.uuid() });
export type OwnerRequest = z.output<typeof ownerSchema>;

export interface UserProfile {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  phoneNumber: string;
}

export interface Dashboard {
  user: UserProfile;
  /** Null for the moment between signing up and the wallet being created. */
  wallet: WalletView | null;
}

export interface ProfileGrpcClient {
  profile: GrpcMethodCall<OwnerRequest, UserProfile>;
}

export interface WalletGrpcClient {
  getWallet: GrpcMethodCall<OwnerRequest, WalletView>;
}
