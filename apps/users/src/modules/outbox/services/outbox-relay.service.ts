import {
  BeforeApplicationShutdown,
  Inject,
  Injectable,
  Logger,
  OnApplicationBootstrap,
} from '@nestjs/common';
import { ClientProxy } from '@nestjs/microservices';
import { redisCall } from 'libs/common/redis';
import { type RequestOf } from 'libs/contracts/message';
import { walletMessages } from 'libs/contracts/wallets';
import {
  OutboxRepository,
  USER_REGISTERED,
} from '../repositories/outbox.repository';

const POLL_MS = 2_000;
const BATCH = 20;

/**
 * Delivers outbox events to the wallet service, at least once. Wallet
 * provisioning is idempotent, so a repeat, or two replicas delivering the same
 * event, is harmless. A wallet-service outage delays wallets, not sign-ups.
 */
@Injectable()
export class OutboxRelayService
  implements OnApplicationBootstrap, BeforeApplicationShutdown
{
  private readonly logger = new Logger(OutboxRelayService.name);
  private timer?: NodeJS.Timeout;
  private running?: Promise<void>;
  private stopping = false;

  constructor(
    private readonly events: OutboxRepository,
    @Inject('WALLETS_REDIS') private readonly client: ClientProxy,
  ) {}

  onApplicationBootstrap() {
    this.timer = setInterval(() => this.wake(), POLL_MS);
  }

  /** Before the Redis client closes: sending after that would reopen it. */
  async beforeApplicationShutdown() {
    this.stopping = true;
    clearInterval(this.timer);
    await this.running;
  }

  /** Runs a pass now unless one is already under way. Never rejects. */
  wake(): void {
    if (this.stopping) return;
    this.running ??= this.deliverDue()
      .catch((error) => this.logger.error(error))
      .finally(() => (this.running = undefined));
  }

  private async deliverDue(): Promise<void> {
    const events = await this.events.findDue(BATCH);
    for (const event of events) {
      if (this.stopping) return;
      try {
        if (event.type !== USER_REGISTERED) {
          throw new Error(`Unknown event type ${event.type}`);
        }
        await redisCall(
          this.client,
          walletMessages.provision,
          event.payload as RequestOf<typeof walletMessages.provision>,
        );
        await this.events.markDelivered(event.id);
      } catch (error) {
        const attempts = event.attempts + 1;
        const waitMs = Math.min(2 ** attempts, 300) * 1_000;
        const lastError = error instanceof Error ? error.message : 'Unknown';
        this.logger.warn(
          `Event ${event.id} failed (attempt ${attempts}): ${lastError}`,
        );
        await this.events.markFailed(
          event.id,
          attempts,
          lastError,
          new Date(Date.now() + waitMs),
        );
      }
    }
  }
}
