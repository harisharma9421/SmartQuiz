import http from 'node:http';
import { createApp } from './app.js';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { pingDatabase, prisma } from './lib/prisma.js';
import { createRedisClient, pingRedis } from './lib/redis.js';
import { PrismaAuthRepository } from './modules/auth/auth.repository.js';
import { PrismaCategoryRepository } from './modules/quizzes/categories.routes.js';
import { createLiveSocketServer } from './modules/sessions/live.gateway.js';

async function bootstrap() {
  const redisClient = createRedisClient(env.REDIS_URL, false);
  const pubClient = createRedisClient(env.REDIS_URL, false);
  const subClient = createRedisClient(env.REDIS_URL, false);

  const app = createApp({
    authRepo: new PrismaAuthRepository(prisma),
    categoryRepo: new PrismaCategoryRepository(prisma),
    checkPostgres: () => pingDatabase(prisma),
    checkRedis: () => pingRedis(redisClient),
  });

  const httpServer = http.createServer(app);
  const io = await createLiveSocketServer(httpServer, { pubClient, subClient });

  httpServer.listen(env.PORT, () => {
    logger.info({ port: env.PORT, env: env.NODE_ENV }, 'QuizPulse API server listening');
  });

  const shutdown = async (signal: string) => {
    logger.info({ signal }, 'Shutting down QuizPulse API');
    io.close();
    httpServer.close(async () => {
      await prisma.$disconnect();
      redisClient.disconnect();
      pubClient.disconnect();
      subClient.disconnect();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

bootstrap().catch((err) => {
  logger.error({ err }, 'Fatal error starting QuizPulse API');
  process.exit(1);
});
