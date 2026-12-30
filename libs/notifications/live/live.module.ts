import { type DynamicModule, Module, type Type } from '@nestjs/common';
import { QueuesModule } from 'libs/queues/queues.module';
import { LiveProcessor } from './live.processor';
import { NotificationsGateway } from './notifications.gateway';

@Module({})
export class LiveModule {
  /** `auth` is a module that exports JwtModule, to check who is connecting. */
  static register(auth: Type): DynamicModule {
    return {
      module: LiveModule,
      imports: [QueuesModule, auth],
      providers: [LiveProcessor, NotificationsGateway],
    };
  }
}
