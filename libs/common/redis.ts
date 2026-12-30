import {
  ClientProxy,
  RedisOptions,
  ServerRedis,
  Transport,
} from '@nestjs/microservices';
import type { Redis } from 'ioredis';
import { firstValueFrom, timeout } from 'rxjs';
import type { z } from 'zod';
import type { Message } from '../contracts/message';
import { env } from './env';
import { toRpcError } from './errors';

const TIMEOUT_MS = 5_000;

interface Packet {
  id?: string;
  expiresAt?: number;
}

export const redisConnection = () => {
  const url = new URL(env('REDIS_URL'));
  // As in redis-cli, a single value before the @ is the password.
  const [username, password] = url.password
    ? [url.username, url.password]
    : ['', url.username];
  return {
    host: url.hostname,
    port: Number(url.port || 6379),
    username: decodeURIComponent(username) || undefined,
    password: decodeURIComponent(password) || undefined,
    db: Number(url.pathname.slice(1) || 0),
    ...(url.protocol === 'rediss:' && { tls: { servername: url.hostname } }),
  };
};

const transport = () => ({
  ...redisConnection(),
  retryAttempts: Number.MAX_SAFE_INTEGER,
  retryDelay: 1_000,
});

export const redisClient = (): RedisOptions => ({
  transport: Transport.REDIS,
  options: {
    ...transport(),
    serializer: {
      serialize: (packet: object) => ({
        ...packet,
        expiresAt: Date.now() + TIMEOUT_MS,
      }),
    },
  },
});

export async function redisCall<Schema extends z.ZodType, Result>(
  client: Pick<ClientProxy, 'send'>,
  message: Message<Schema, Result>,
  data: z.input<Schema>,
): Promise<Result> {
  try {
    return await firstValueFrom(
      client.send<Result>(message.pattern, data).pipe(timeout(TIMEOUT_MS)),
    );
  } catch (error) {
    throw toRpcError(error);
  }
}

/**
 * Nest's Redis transport is pub/sub: every running copy of a service receives
 * every request, and a client that loses its connection sends queued requests
 * when it returns. Here one copy claims each request, and requests nobody is
 * waiting for any more are dropped, so a transfer cannot run after the customer
 * was told it failed to go through.
 */
export class RedisServer extends ServerRedis {
  constructor() {
    super(transport());
  }

  override async handleMessage(
    channel: string,
    buffer: string,
    pub: Redis,
    pattern: string,
  ): Promise<void> {
    const packet = this.parseMessage(buffer) as Packet;
    if (this.isStale(packet)) return;
    const claimed = await pub.set(
      `${channel}:claim:${packet.id}`,
      '1',
      'PX',
      TIMEOUT_MS * 2,
      'NX',
    );
    // Checked again because claiming can itself wait for Redis to come back.
    if (claimed !== 'OK' || this.isStale(packet)) return;
    await super.handleMessage(channel, buffer, pub, pattern);
  }

  private isStale({ id, expiresAt }: Packet): boolean {
    if (id && expiresAt && expiresAt > Date.now()) return false;
    this.logger.warn('Dropped a request that had expired or was malformed');
    return true;
  }
}
