import http from 'node:http';
import { createApp } from './app.js';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { pingDatabase, prisma } from './lib/prisma.js';
import { createRedisClient, pingRedis } from './lib/redis.js';
import { PrismaAdminStore } from './modules/admin/admin.routes.js';
import { PrismaAnalyticsStore } from './modules/analytics/analytics.routes.js';
import { PrismaAttemptStore } from './modules/attempts/attempts.store.js';
import { PrismaAuthRepository } from './modules/auth/auth.repository.js';
import { PrismaGamificationStore } from './modules/gamification/gamification.routes.js';
import { PrismaNotificationStore } from './modules/notifications/notifications.routes.js';
import { PrismaCategoryRepository } from './modules/quizzes/categories.routes.js';
import { PrismaQuizStore } from './modules/quizzes/quizzes.store.js';
import { createLiveSocketServer, type LiveRoomCoordinator } from './modules/sessions/live.gateway.js';
import { PrismaSessionStore } from './modules/sessions/sessions.store.js';

async function bootstrap() {
  const redisClient = createRedisClient(env.REDIS_URL, false);
  const pubClient = createRedisClient(env.REDIS_URL, false);
  const subClient = createRedisClient(env.REDIS_URL, false);

  const sessionStore = new PrismaSessionStore(prisma);
  let coordinatorRef: LiveRoomCoordinator | null = null;

  const app = createApp({
    authRepo: new PrismaAuthRepository(prisma),
    categoryRepo: new PrismaCategoryRepository(prisma),
    quizStore: new PrismaQuizStore(prisma),
    attemptStore: new PrismaAttemptStore(prisma),
    sessionStore,
    gamificationStore: new PrismaGamificationStore(prisma),
    analyticsStore: new PrismaAnalyticsStore(prisma),
    notificationStore: new PrismaNotificationStore(prisma),
    adminStore: new PrismaAdminStore(prisma),
    getLiveCoordinator: () => coordinatorRef,
    checkPostgres: () => pingDatabase(prisma),
    checkRedis: () => pingRedis(redisClient),
  });

  const httpServer = http.createServer(app);
  const { io, coordinator } = await createLiveSocketServer(httpServer, sessionStore, {
    pubClient,
    subClient,
  });
  coordinatorRef = coordinator;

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
