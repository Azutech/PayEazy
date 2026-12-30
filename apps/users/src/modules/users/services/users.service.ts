import { status } from '@grpc/grpc-js';
import { Injectable } from '@nestjs/common';
import { rpcError } from 'libs/common/errors';
import type { UserProfile } from 'libs/contracts/dashboard';
import { UsersRepository } from '../repositories/users.repository';

@Injectable()
export class UsersService {
  constructor(private readonly users: UsersRepository) {}

  async profile(userId: string): Promise<UserProfile> {
    const user = await this.users.findById(userId);
    if (!user) throw rpcError(status.NOT_FOUND, 'User not found');
    return {
      id: user.id,
      firstName: user.firstName ?? '',
      lastName: user.lastName ?? '',
      email: user.email,
      phoneNumber: user.phoneNumber,
    };
  }
}
