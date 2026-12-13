import Redis from 'ioredis';
import { Queue } from 'bullmq';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';

export function createRedisClient(
  url: string = env.REDIS_URL ?? 'redis://localhost:6379',
  forBullMq = false,
): Redis {
  const client = new Redis(url, {
    lazyConnect: true,
    enableReadyCheck: true,
    connectTimeout: forBullMq ? 10000 : 1500,
    maxRetriesPerRequest: forBullMq ? null : 2,
    retryStrategy: forBullMq
      ? (times) => Math.max(Math.min(Math.exp(times), 20000), 1000)
      : () => null,
  });

  client.on('error', (err) => {
    logger.warn({ err: err.message }, 'Redis connection error');
  });

  return client;
}

export async function pingRedis(client: Redis | null): Promise<boolean> {
  if (!client) return false;
  try {
    if (client.status === 'wait') {
      await client.connect();
    }
    const pong = await client.ping();
    return pong === 'PONG';
  } catch {
    return false;
  }
}

export function createNotificationQueue(connection: Redis): Queue {
  return new Queue('notifications', {
    connection,
    defaultJobOptions: {
      attempts: 3,
      backoff: { type: 'exponential', delay: 1000 },
      removeOnComplete: 500,
      removeOnFail: 1000,
    },
  });
}
