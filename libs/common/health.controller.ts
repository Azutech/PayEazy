import { Controller, Inject, Logger } from '@nestjs/common';
import { GrpcMethod } from '@nestjs/microservices';

/** Provide a function that rejects when the service cannot do its job. */
export const HEALTH_PROBE = Symbol('HEALTH_PROBE');

@Controller()
export class HealthController {
  private readonly logger = new Logger(HealthController.name);

  constructor(
    @Inject(HEALTH_PROBE) private readonly probe: () => Promise<unknown>,
  ) {}

  @GrpcMethod('Health', 'Check')
  async check() {
    try {
      await this.probe();
      return { status: 'SERVING' };
    } catch (error) {
      this.logger.error(error);
      return { status: 'NOT_SERVING' };
    }
  }
}
