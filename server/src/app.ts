import compression from 'compression';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { type Express, type RequestHandler } from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import pinoHttp from 'pino-http';
import swaggerUi from 'swagger-ui-express';
import { createSuperAdminRouter } from './modules/admin/super-admin.routes.js';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { openApiSpec } from './config/swagger.js';
import {
  createAuthenticateMiddleware,
  createOptionalAuthenticateMiddleware,
} from './middleware/auth.js';
import { errorHandler, notFoundHandler } from './middleware/error-handler.js';
import { requestIdMiddleware } from './middleware/request-id.js';
import { createAdminRouter, createReportsRouter, type AdminStore } from './modules/admin/admin.routes.js';
import { createAnalyticsRouter, type AnalyticsStore } from './modules/analytics/analytics.routes.js';
import { createAttemptsRouter } from './modules/attempts/attempts.routes.js';
import type { AttemptStore } from './modules/attempts/attempts.store.js';
import type { AuthRepository } from './modules/auth/auth.repository.js';
import { createAuthRouter } from './modules/auth/auth.routes.js';
import { AuthService } from './modules/auth/auth.service.js';
import {
  createGamificationRouters,
  type GamificationStore,
} from './modules/gamification/gamification.routes.js';
import {
  createNotificationsRouter,
  type NotificationStore,
} from './modules/notifications/notifications.routes.js';
import {
  createCategoryRouters,
  type CategoryRepository,
} from './modules/quizzes/categories.routes.js';
import { createQuestionBankRouter, createQuizzesRouter } from './modules/quizzes/quizzes.routes.js';
import type { QuizStore } from './modules/quizzes/quizzes.store.js';
import type { LiveRoomCoordinator } from './modules/sessions/live.gateway.js';
import { createSessionsRouter } from './modules/sessions/sessions.routes.js';
import type { SessionStore } from './modules/sessions/sessions.store.js';
import { UsernameRecommendationEngine } from './modules/users/username-engine.js';
import { createUsersRouter } from './modules/users/users.routes.js';
import { UsersService } from './modules/users/users.service.js';

export const MODULAR_MONOLITH_MODULES = [
  'auth',
  'users',
  'roles',
  'quizzes',
  'questions',
  'question-bank',
  'attempts',
  'scoring',
  'sessions',
  'gamification',
  'leaderboard',
  'analytics',
  'notifications',
  'admin',
] as const;

export interface AppDependencies {
  authRepo: AuthRepository;
  categoryRepo: CategoryRepository;
  quizStore: QuizStore;
  attemptStore: AttemptStore;
  sessionStore: SessionStore;
  gamificationStore: GamificationStore;
  analyticsStore: AnalyticsStore;
  notificationStore: NotificationStore;
  adminStore: AdminStore;
  getLiveCoordinator?: () => LiveRoomCoordinator | null;
  checkPostgres: () => Promise<boolean>;
  checkRedis: () => Promise<boolean>;
  disableRateLimit?: boolean;
}

export function createApp(deps: AppDependencies): Express {
  const app = express();

  app.disable('x-powered-by');
  app.use(requestIdMiddleware);
  app.use(helmet());
  app.use(
    cors({
      origin: env.CORS_ORIGIN.split(',').map((o) => o.trim()),
      credentials: true,
    }),
  );
  app.use(compression());
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());

  if (env.NODE_ENV !== 'test') {
    app.use((req, res, next) => {
      const start = Date.now();
      res.on('finish', () => {
        const ms = Date.now() - start;
        const url = req.originalUrl || req.url;
        let label = 'OK';
        if (res.statusCode >= 400) {
          label = 'Request failed';
        } else if (url.includes('/auth/login')) {
          label = 'Logged in successfully';
        } else if (url.includes('/auth/logout')) {
          label = 'Logged out';
        } else if (url.includes('/auth/register')) {
          label = 'Registered successfully';
        } else if (url.includes('/auth/forgot-password')) {
          label = 'Password reset requested';
        } else if (url.includes('/auth/reset-password')) {
          label = 'Password reset successfully';
        }
        console.log(`[${new Date().toLocaleTimeString()}] ${req.method} ${url} -> ${label} (${res.statusCode}, ${ms}ms)`);
      });
      next();
    });
  }

  const authRateLimiter: RequestHandler | undefined = deps.disableRateLimit
    ? undefined
    : rateLimit({
        windowMs: 15 * 60 * 1000,
        max: 40,
        standardHeaders: true,
        legacyHeaders: false,
      });

  const authenticate = createAuthenticateMiddleware(deps.authRepo);
  const optionalAuthenticate = createOptionalAuthenticateMiddleware(deps.authRepo);
  const usernameEngine = new UsernameRecommendationEngine(deps.authRepo);
  const authService = new AuthService(
    deps.authRepo,
    env.JWT_ACCESS_SECRET,
    env.JWT_ACCESS_EXPIRES_IN,
    env.REFRESH_TOKEN_TTL_DAYS,
    usernameEngine,
  );
  const usersService = new UsersService(deps.authRepo, usernameEngine);
  const categoryRouters = createCategoryRouters(deps.categoryRepo, authenticate);
  const gamificationRouters = createGamificationRouters(deps.gamificationStore, authenticate);

  app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(openApiSpec));

  app.get('/api/v1/health', async (_req, res) => {
    const [postgresUp, redisUp] = await Promise.all([deps.checkPostgres(), deps.checkRedis()]);
    const allReady = postgresUp && redisUp;
    res.status(allReady ? 200 : 503).json({
      success: true,
      data: {
        status: allReady ? 'ok' : 'degraded',
        uptimeSec: Math.round(process.uptime()),
        modules: MODULAR_MONOLITH_MODULES.length,
        dependencies: {
          postgres: postgresUp ? 'up' : 'down',
          redis: redisUp ? 'up' : 'down',
        },
        timestamp: new Date().toISOString(),
      },
    });
  });

  app.use('/api/v1/auth', createAuthRouter(authService, authenticate, authRateLimiter));
  app.use('/api/v1/users', createUsersRouter(usersService, authenticate, optionalAuthenticate));
  app.use('/api/v1/categories', categoryRouters.publicRouter);
  app.use('/api/v1/admin/categories', categoryRouters.adminRouter);
  app.use(
    '/api/v1/quizzes',
    createQuizzesRouter(deps.quizStore, deps.attemptStore, authenticate, optionalAuthenticate),
  );
  app.use('/api/v1/question-bank', createQuestionBankRouter(deps.quizStore, authenticate));
  app.use('/api/v1/attempts', createAttemptsRouter(deps.attemptStore, authenticate));
  app.use(
    '/api/v1/sessions',
    createSessionsRouter(
      deps.sessionStore,
      deps.quizStore,
      authenticate,
      deps.getLiveCoordinator ?? (() => null),
    ),
  );
  app.use('/api/v1/gamification', gamificationRouters.gamificationRouter);
  app.use('/api/v1/achievements', gamificationRouters.achievementsRouter);
  app.use('/api/v1/leaderboards', gamificationRouters.leaderboardsRouter);
  app.use('/api/v1/analytics', createAnalyticsRouter(deps.analyticsStore, authenticate));
  app.use('/api/v1/notifications', createNotificationsRouter(deps.notificationStore, authenticate));
  app.use('/api/v1/reports', createReportsRouter(deps.adminStore, authenticate));
  app.use('/api/v1/admin', createAdminRouter(deps.adminStore, authenticate));
  app.use('/api/v1/super-admin', createSuperAdminRouter(authenticate));

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
