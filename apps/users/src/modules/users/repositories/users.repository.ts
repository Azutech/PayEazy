import { Injectable } from '@nestjs/common';
import { Prisma, type User } from '@wallet-bank/users-db';
import { PrismaService } from '../../../infrastructure/database/prisma.service';
import { USER_REGISTERED } from '../../outbox/repositories/outbox.repository';

export type NewUser = Pick<
  Prisma.UserCreateInput,
  'email' | 'phoneNumber' | 'password'
> & { firstName: string; lastName: string };

type AuditAction = 'user.login' | 'user.login_failed';

@Injectable()
export class UsersRepository {
  constructor(private readonly prisma: PrismaService) {}

  findById(id: string): Promise<User | null> {
    return this.prisma.user.findUnique({ where: { id } });
  }

  findByEmail(email: string): Promise<User | null> {
    return this.prisma.user.findUnique({ where: { email } });
  }

  /**
   * Creates a pending user, and the event that gets them a wallet, together.
   * Null if the email or phone number is taken.
   */
  async register(user: NewUser): Promise<User | null> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const created = await tx.user.create({
          data: {
            ...user,
            status: 'pending',
            kycProfile: { create: { status: 'pending' } },
          },
        });
        await tx.outboxEvent.create({
          data: {
            type: USER_REGISTERED,
            payload: {
              userId: created.id,
              holderName: `${user.firstName} ${user.lastName}`,
            },
          },
        });
        await tx.auditLog.create({
          data: { action: 'user.registered', userId: created.id },
        });
        return created;
      });
    } catch (error) {
      const isTaken =
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002';
      if (isTaken) return null;
      throw error;
    }
  }

  async activate(id: string): Promise<void> {
    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id },
        data: {
          emailVerifiedAt: new Date(),
          isActive: true,
          status: 'active',
        },
      }),
      this.prisma.auditLog.create({
        data: { action: 'user.verified', userId: id },
      }),
    ]);
  }

  async audit(action: AuditAction, userId: string): Promise<void> {
    await this.prisma.auditLog.create({ data: { action, userId } });
  }
}
