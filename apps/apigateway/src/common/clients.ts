import {
  Global,
  Inject,
  Injectable,
  Module,
  OnModuleInit,
} from '@nestjs/common';
import type { ClientGrpc } from '@nestjs/microservices';
import { ClientsModule } from '@nestjs/microservices';
import {
  HealthClient,
  UserServiceClient,
  WalletServiceClient,
} from 'libs/common/contracts';
import { env } from 'libs/common/env';
import { grpcOptions } from 'libs/common/grpc';

/** Typed handles on the services behind the gateway. */
@Injectable()
export class Services implements OnModuleInit {
  users!: UserServiceClient;
  wallets!: WalletServiceClient;
  health!: Record<'users' | 'wallets', HealthClient>;

  constructor(
    @Inject('USER_SERVICE') private readonly userClient: ClientGrpc,
    @Inject('WALLET_SERVICE') private readonly walletClient: ClientGrpc,
  ) {}

  onModuleInit() {
    this.users = this.userClient.getService('UserService');
    this.wallets = this.walletClient.getService('WalletService');
    this.health = {
      users: this.userClient.getService('Health'),
      wallets: this.walletClient.getService('Health'),
    };
  }
}

@Global()
@Module({
  imports: [
    ClientsModule.registerAsync([
      {
        name: 'USER_SERVICE',
        useFactory: () => grpcOptions('user', env('USERS_GRPC_URL')),
      },
      {
        name: 'WALLET_SERVICE',
        useFactory: () => grpcOptions('wallet', env('WALLETS_GRPC_URL')),
      },
    ]),
  ],
  providers: [Services],
  exports: [Services],
})
export class ServicesModule {}
