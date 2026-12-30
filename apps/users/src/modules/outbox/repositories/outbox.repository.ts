import { Injectable } from '@nestjs/common';
import type { OutboxEvent } from '@wallet-bank/users-db';
import { PrismaService } from '../../../infrastructure/database/prisma.service';

export const USER_REGISTERED = 'user.registered';

@Injectable()
export class OutboxRepository {
  constructor(private readonly prisma: PrismaService) {}

  findDue(limit: number): Promise<OutboxEvent[]> {
    return this.prisma.outboxEvent.findMany({
      where: { processedAt: null, availableAt: { lte: new Date() } },
      orderBy: { createdAt: 'asc' },
      take: limit,
    });
  }

  async markDelivered(id: string): Promise<void> {
    await this.prisma.outboxEvent.update({
      where: { id },
      data: { processedAt: new Date(), lastError: null },
    });
  }

  async markFailed(
    id: string,
    attempts: number,
    lastError: string,
    availableAt: Date,
  ): Promise<void> {
    await this.prisma.outboxEvent.update({
      where: { id },
      data: { attempts, lastError, availableAt },
    });
  }
}
