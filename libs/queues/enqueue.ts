import { Logger } from '@nestjs/common';
import type { JobsOptions, Queue } from 'bullmq';

/**
 * Adds a job without making the caller wait or fail: a sign-up or transfer that
 * has gone through must not report an error because its notification did not.
 * While Redis is unreachable, jobs wait in this process's memory.
 */
export function enqueue<Data>(
  queue: Queue,
  name: string,
  data: Data,
  options?: JobsOptions,
): void {
  queue.add(name, data, options).catch((error: Error) => {
    new Logger('Queue').error(`Lost a ${name} job: ${error.message}`);
  });
}
