import { Controller } from '@nestjs/common';
import { GrpcMethod, Payload } from '@nestjs/microservices';
import { ZodPipe } from 'libs/common/zod.pipe';
import {
  type OwnerRequest,
  ownerSchema,
  type UserProfile,
} from 'libs/contracts/dashboard';
import { UsersService } from '../services/users.service';

@Controller()
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @GrpcMethod('UserService', 'Profile')
  profile(
    @Payload(new ZodPipe(ownerSchema)) data: OwnerRequest,
  ): Promise<UserProfile> {
    return this.users.profile(data.userId);
  }
}
