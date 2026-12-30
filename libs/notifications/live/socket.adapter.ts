import { type INestApplicationContext, Logger } from '@nestjs/common';
import { IoAdapter } from '@nestjs/platform-socket.io';
import { createAdapter } from '@socket.io/redis-adapter';
import { Redis } from 'ioredis';
import { redisConnection } from 'libs/common/redis';
import { NAMESPACE } from 'libs/contracts/message';
import type { Server, ServerOptions } from 'socket.io';

/** Socket.IO whose copies share messages over Redis. */
export class SocketAdapter extends IoAdapter {
  private readonly connections = [this.connect(), this.connect()];

  constructor(
    app: INestApplicationContext,
    private readonly origin: string[] | false,
  ) {
    super(app);
  }

  override createIOServer(port: number, options?: ServerOptions): Server {
    const server = super.createIOServer(port, {
      ...options,
      cors: { origin: this.origin },
      // Long polling would need every request to reach the same gateway copy.
      transports: ['websocket'],
      serveClient: false,
      maxHttpBufferSize: 4_096, // clients only ever send a token
    } as ServerOptions) as Server;
    const [publisher, subscriber] = this.connections;
    server.adapter(
      createAdapter(publisher, subscriber, { key: `${NAMESPACE}:socket` }),
    );
    return server;
  }

  override async dispose(): Promise<void> {
    await super.dispose();
    for (const connection of this.connections) {
      // quit() lets commands in flight finish, but waits for ever when down.
      if (connection.status === 'ready') await connection.quit();
      else connection.disconnect();
    }
  }

  private connect(): Redis {
    const redis = new Redis({
      ...redisConnection(),
      maxRetriesPerRequest: null,
    });
    redis.on('error', (error) => new Logger('Sockets').error(error.message));
    return redis;
  }
}
