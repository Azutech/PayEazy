import {
  Inject,
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnApplicationShutdown,
} from '@nestjs/common';
import type { ClientGrpc } from '@nestjs/microservices';
import {
  ProvisionWalletRequest,
  WalletServiceClient,
} from 'libs/common/contracts';
import { grpcCall } from 'libs/common/grpc';
import { PrismaService } from '../database/prisma.service';

export const USER_REGISTERED = 'user.registered';
const POLL_MS = 2_000;
const BATCH = 20;

/**
 * Delivers outbox events to the wallet service, at least once. Wallet
 * provisioning is idempotent, so a repeat, or two replicas delivering the same
 * event, is harmless. A wallet-service outage delays wallets, not sign-ups.
 */
@Injectable()
export class OutboxRelay
  implements OnApplicationBootstrap, OnApplicationShutdown
{
  private readonly logger = new Logger(OutboxRelay.name);
  private timer?: NodeJS.Timeout;
  private running?: Promise<void>;

  constructor(
    private readonly prisma: PrismaService,
    @Inject('WALLET_SERVICE') private readonly client: ClientGrpc,
  ) {}

  onApplicationBootstrap() {
    this.timer = setInterval(() => this.wake(), POLL_MS);
  }

  async onApplicationShutdown() {
    clearInterval(this.timer);
    await this.running;
  }

  /** Runs a pass now unless one is already under way. Never rejects. */
  wake(): void {
    this.running ??= this.deliverDue()
      .catch((error) => this.logger.error(error))
      .finally(() => (this.running = undefined));
  }

  private async deliverDue(): Promise<void> {
    const events = await this.prisma.outboxEvent.findMany({
      where: { processedAt: null, availableAt: { lte: new Date() } },
      orderBy: { createdAt: 'asc' },
      take: BATCH,
    });
    const wallets =
      this.client.getService<WalletServiceClient>('WalletService');
    for (const event of events) {
      try {
        if (event.type !== USER_REGISTERED) {
          throw new Error(`Unknown event type ${event.type}`);
        }
        await grpcCall(
          wallets.provisionWallet,
          event.payload as unknown as ProvisionWalletRequest,
        );
        await this.prisma.outboxEvent.update({
          where: { id: event.id },
          data: { processedAt: new Date(), lastError: null },
        });
      } catch (error) {
        const attempts = event.attempts + 1;
        const waitMs = Math.min(2 ** attempts, 300) * 1_000;
        const lastError = error instanceof Error ? error.message : 'Unknown';
        this.logger.warn(
          `Event ${event.id} failed (attempt ${attempts}): ${lastError}`,
        );
        await this.prisma.outboxEvent.update({
          where: { id: event.id },
          data: {
            attempts,
            lastError,
            availableAt: new Date(Date.now() + waitMs),
          },
        });
      }
    }
  }
}
