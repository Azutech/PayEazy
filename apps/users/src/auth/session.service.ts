import { createHash, randomBytes } from 'crypto';
import { status } from '@grpc/grpc-js';
import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { rpcError } from 'libs/common/errors';
import type { Session } from 'libs/contracts/auth';
import { PrismaService } from '../database/prisma.service';

const ACCESS_SECONDS = 15 * 60;
const REFRESH_MS = 7 * 24 * 60 * 60_000;

const hashToken = (token: string) =>
  createHash('sha256').update(token).digest('hex');

const expired = () =>
  rpcError(status.UNAUTHENTICATED, 'Your session has ended. Sign in again.');

@Injectable()
export class SessionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
  ) {}

  async start(userId: string): Promise<Session> {
    const refreshToken = randomBytes(32).toString('base64url');
    await this.prisma.refreshToken.create({
      data: {
        userId,
        tokenHash: hashToken(refreshToken),
        expiresAt: new Date(Date.now() + REFRESH_MS),
      },
    });
    const accessToken = await this.jwt.signAsync(
      { sub: userId },
      { expiresIn: ACCESS_SECONDS },
    );
    return { accessToken, refreshToken, expiresIn: ACCESS_SECONDS };
  }

  /** Each refresh token works once. Reuse means theft, so end every session. */
  async rotate(refreshToken: string): Promise<Session> {
    const token = await this.prisma.refreshToken.findUnique({
      where: { tokenHash: hashToken(refreshToken) },
      include: { user: true },
    });
    if (!token || token.expiresAt < new Date()) throw expired();
    const revoked = await this.prisma.refreshToken.updateMany({
      where: { id: token.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    if (revoked.count === 0 || !token.user.isActive) {
      await this.prisma.refreshToken.updateMany({
        where: { userId: token.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      throw expired();
    }
    return this.start(token.userId);
  }

  async end(refreshToken: string): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: { tokenHash: hashToken(refreshToken), revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }
}
