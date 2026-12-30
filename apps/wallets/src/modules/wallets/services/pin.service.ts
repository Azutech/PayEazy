import { status } from '@grpc/grpc-js';
import { Injectable } from '@nestjs/common';
import { compare, hash } from 'bcrypt';
import { rpcError } from 'libs/common/errors';
import type { RequestOf } from 'libs/contracts/message';
import type { walletMessages } from 'libs/contracts/wallets';
import { PinsRepository } from '../repositories/pins.repository';

const MAX_ATTEMPTS = 5;
const LOCK_MS = 15 * 60_000;

type SetPinRequest = RequestOf<typeof walletMessages.setPin>;

@Injectable()
export class PinService {
  constructor(private readonly pins: PinsRepository) {}

  async set({ userId, pin, currentPin = '' }: SetPinRequest): Promise<void> {
    const wallet = await this.pins.findWallet(userId);
    if (!wallet) throw rpcError(status.NOT_FOUND, 'Wallet not found');
    if (wallet.pinHash) await this.verify(wallet.id, currentPin);
    const newHash = await hash(pin, 12);
    if (!(await this.pins.replace(wallet.id, wallet.pinHash, newHash))) {
      throw rpcError(status.ABORTED, 'Your PIN was just changed. Try again.');
    }
  }

  async verify(walletId: string, pin: string): Promise<void> {
    await this.pins.unlockIfDue(walletId);
    // Count the attempt before comparing, so parallel guesses cannot slip past.
    if (!(await this.pins.claimAttempt(walletId, MAX_ATTEMPTS))) {
      await this.lockIfSpent(walletId);
      throw rpcError(
        status.RESOURCE_EXHAUSTED,
        'Too many wrong PINs. Try again in 15 minutes.',
      );
    }
    const pinHash = await this.pins.findHash(walletId);
    if (!pinHash) {
      await this.pins.resetAttempts(walletId);
      throw rpcError(
        status.FAILED_PRECONDITION,
        'Set a transaction PIN before you send money',
      );
    }
    if (!(await compare(pin, pinHash))) {
      await this.lockIfSpent(walletId);
      throw rpcError(status.PERMISSION_DENIED, 'Incorrect PIN');
    }
    await this.pins.resetAttempts(walletId);
  }

  private lockIfSpent(walletId: string): Promise<void> {
    const until = new Date(Date.now() + LOCK_MS);
    return this.pins.lockIfSpent(walletId, MAX_ATTEMPTS, until);
  }
}
