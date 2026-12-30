import {
  Global,
  Inject,
  Injectable,
  Module,
  OnModuleInit,
} from '@nestjs/common';
import type { ClientGrpc } from '@nestjs/microservices';
import { ClientProxy, ClientsModule } from '@nestjs/microservices';
import { env } from 'libs/common/env';
import { grpcOptions, HealthClient } from 'libs/common/grpc';
import { redisClient } from 'libs/common/redis';
import type { AuthGrpcClient } from 'libs/contracts/auth';
import type {
  ProfileGrpcClient,
  WalletGrpcClient,
} from 'libs/contracts/dashboard';

/** gRPC: auth, the dashboard and health checks. */
@Injectable()
export class GrpcClients implements OnModuleInit {
  users!: AuthGrpcClient & ProfileGrpcClient;
  wallets!: WalletGrpcClient;
  health!: Record<'users' | 'wallets', HealthClient>;

  constructor(
    @Inject('USERS_GRPC') private readonly usersGrpc: ClientGrpc,
    @Inject('WALLETS_GRPC') private readonly walletsGrpc: ClientGrpc,
  ) {}

  onModuleInit() {
    this.users = this.usersGrpc.getService('UserService');
    this.wallets = this.walletsGrpc.getService('WalletService');
    this.health = {
      users: this.usersGrpc.getService('Health'),
      wallets: this.walletsGrpc.getService('Health'),
    };
  }
}

/** Redis: everything else the wallet service does. */
@Injectable()
export class WalletsRedis {
  constructor(@Inject('WALLETS_REDIS') readonly client: ClientProxy) {}
}

@Global()
@Module({
  imports: [
    ClientsModule.registerAsync([
      {
        name: 'USERS_GRPC',
        useFactory: () => grpcOptions('user', env('USERS_GRPC_URL')),
      },
      {
        name: 'WALLETS_GRPC',
        useFactory: () => grpcOptions('wallet', env('WALLETS_GRPC_URL')),
      },
      { name: 'WALLETS_REDIS', useFactory: redisClient },
    ]),
  ],
  providers: [GrpcClients, WalletsRedis],
  exports: [GrpcClients, WalletsRedis],
})
export class ClientsProvider {}
