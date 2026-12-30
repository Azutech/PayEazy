import { createHash, randomBytes } from 'crypto';
import { status } from '@grpc/grpc-js';
import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { rpcError } from 'libs/common/errors';
import type { Session } from 'libs/contracts/auth';
import { SessionsRepository } from '../repositories/sessions.repository';

const ACCESS_SECONDS = 15 * 60;
const REFRESH_MS = 7 * 24 * 60 * 60_000;

const hashToken = (token: string) =>
  createHash('sha256').update(token).digest('hex');

const expired = () =>
  rpcError(status.UNAUTHENTICATED, 'Your session has ended. Sign in again.');

@Injectable()
export class SessionService {
  constructor(
    private readonly sessions: SessionsRepository,
    private readonly jwt: JwtService,
  ) {}

  async start(userId: string): Promise<Session> {
    const refreshToken = randomBytes(32).toString('base64url');
    await this.sessions.create(
      userId,
      hashToken(refreshToken),
      new Date(Date.now() + REFRESH_MS),
    );
    const accessToken = await this.jwt.signAsync(
      { sub: userId },
      { expiresIn: ACCESS_SECONDS },
    );
    return { accessToken, refreshToken, expiresIn: ACCESS_SECONDS };
  }

  /** Each refresh token works once. Reuse means theft, so end every session. */
  async rotate(refreshToken: string): Promise<Session> {
    const tokenHash = hashToken(refreshToken);
    const token = await this.sessions.findWithUser(tokenHash);
    if (!token || token.expiresAt < new Date()) throw expired();
    const isFirstUse = await this.sessions.revoke(tokenHash);
    if (!isFirstUse || !token.user.isActive) {
      await this.sessions.revokeAll(token.userId);
      throw expired();
    }
    return this.start(token.userId);
  }

  async end(refreshToken: string): Promise<void> {
    await this.sessions.revoke(hashToken(refreshToken));
  }
}
