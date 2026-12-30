import { type DynamicModule, Module, type Type } from '@nestjs/common';
import { QueuesModule } from 'libs/queues/queues.module';
import { MailDirectory } from './mail.directory';
import { MailProcessor } from './mail.processor';
import { MailerService } from './mailer.service';

@Module({})
export class MailModule {
  /** `source` is a module that exports `directory`. */
  static register(source: Type, directory: Type<MailDirectory>): DynamicModule {
    return {
      module: MailModule,
      imports: [QueuesModule, source],
      providers: [
        MailerService,
        MailProcessor,
        { provide: MailDirectory, useExisting: directory },
      ],
    };
  }
}
