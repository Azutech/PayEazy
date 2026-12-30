import type { QueueOptions } from 'bullmq';
import { redisConnection } from 'libs/common/redis';
import { NAMESPACE } from 'libs/contracts/message';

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
