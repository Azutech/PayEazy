// Travels over Redis.
import { z } from 'zod';
import { type Acknowledgement, defineMessage } from './message';

export const pin = z.string().regex(/^\d{4}$/, 'must be 4 digits');
export const accountNumber = z.string().regex(/^\d{10}$/, 'must be 10 digits');

export const setPinSchema = z.strictObject({
  pin,
  /** Required when a PIN already exists. */
  currentPin: pin.optional(),
});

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

export const walletMessages = {
  ping: defineMessage<Acknowledgement>()('wallets.ping', z.strictObject({})),
  get: defineMessage<WalletView>()(
    'wallets.get',
    z.strictObject({ userId: z.uuid() }),
  ),
  /** Safe to repeat. */
  provision: defineMessage<WalletView>()(
    'wallets.provision',
    z.strictObject({ userId: z.uuid(), holderName: z.string().max(130) }),
  ),
  setPin: defineMessage<Acknowledgement>()(
    'wallets.set-pin',
    setPinSchema.extend({ userId: z.uuid() }),
  ),
  resolveAccount: defineMessage<ResolvedAccount>()(
    'wallets.resolve-account',
    z.strictObject({ accountNumber }),
  ),
};
