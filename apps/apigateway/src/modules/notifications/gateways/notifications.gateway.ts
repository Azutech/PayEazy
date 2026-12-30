import { JwtService } from '@nestjs/jwt';
import {
  OnGatewayConnection,
  OnGatewayInit,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import type { LiveEvents } from 'libs/contracts/notifications';
import type { DefaultEventsMap, Server, Socket } from 'socket.io';

interface Session {
  userId: string;
  expiresAt: number;
}
type LiveServer = Server<
  Record<string, never>,
  LiveEvents,
  DefaultEventsMap,
  Session
>;
type LiveSocket = Socket<
  Record<string, never>,
  LiveEvents,
  DefaultEventsMap,
  Session
>;

const roomOf = (userId: string) => `user:${userId}`;

/** Pushes events to signed-in customers. Accepts nothing from them. */
@WebSocketGateway()
export class NotificationsGateway
  implements OnGatewayInit<LiveServer>, OnGatewayConnection<LiveSocket>
{
  @WebSocketServer() private readonly server!: LiveServer;

  constructor(private readonly jwt: JwtService) {}

  afterInit(server: LiveServer) {
    // Before the connection is accepted, so nobody is connected unverified.
    server.use((socket, next) => {
      this.jwt
        .verifyAsync<{ sub: string; exp: number }>(
          String(socket.handshake.auth.token),
        )
        .then(({ sub, exp }) => {
          socket.data = { userId: sub, expiresAt: exp * 1_000 };
          next();
        })
        .catch(() => next(new Error('Sign in first')));
    });
  }

  async handleConnection(socket: LiveSocket) {
    const { userId, expiresAt } = socket.data;
    // Dropping the connection makes the client reconnect with a newer token.
    const timer = setTimeout(() => socket.conn.close(), expiresAt - Date.now());
    socket.on('disconnect', () => clearTimeout(timer));
    await socket.join(roomOf(userId));
  }

  /** Reaches the customer on whichever copy of the gateway they are using. */
  send<Event extends keyof LiveEvents>(
    userId: string,
    event: Event,
    ...payload: Parameters<LiveEvents[Event]>
  ): void {
    this.server.to(roomOf(userId)).emit(event, ...payload);
  }
}
