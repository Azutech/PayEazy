import { Logger } from '@nestjs/common';
import type { JobsOptions, Queue, QueueOptions } from 'bullmq';
import { NAMESPACE } from '../contracts/message';
import { redisConnection } from './redis';

const DAY_S = 86_400;

export const queueOptions = (): QueueOptions => ({
  connection: redisConnection(),
  prefix: `${NAMESPACE}:queue`,
  defaultJobOptions: {
    // Waits 5s, 10s, 20s... and gives up after about 40 minutes.
    attempts: 10,
    backoff: { type: 'exponential', delay: 5_000 },
    // Jobs hold customers' details, so they do not outlive their use.
    removeOnComplete: true,
    removeOnFail: { age: 7 * DAY_S, count: 1_000 },
  },
});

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
