import compression from 'compression';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { type Express, type RequestHandler } from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import pinoHttp from 'pino-http';
import swaggerUi from 'swagger-ui-express';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { openApiSpec } from './config/swagger.js';
import { createAuthenticateMiddleware } from './middleware/auth.js';
import { errorHandler, notFoundHandler } from './middleware/error-handler.js';
import { requestIdMiddleware } from './middleware/request-id.js';
import type { AuthRepository } from './modules/auth/auth.repository.js';
import { createAuthRouter } from './modules/auth/auth.routes.js';
import { AuthService } from './modules/auth/auth.service.js';
import {
  createCategoryRouters,
  type CategoryRepository,
} from './modules/quizzes/categories.routes.js';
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
    app.use(
      pinoHttp({
        logger,
        genReqId: (req) => req.requestId,
      }),
    );
  }

  const authRateLimiter: RequestHandler | undefined = deps.disableRateLimit
    ? undefined
    : rateLimit({
        windowMs: 15 * 60 * 1000,
        max: 30,
        standardHeaders: true,
        legacyHeaders: false,
      });

  const authenticate = createAuthenticateMiddleware(deps.authRepo);
  const authService = new AuthService(deps.authRepo);
  const usersService = new UsersService(deps.authRepo);
  const categoryRouters = createCategoryRouters(deps.categoryRepo, authenticate);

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
  app.use('/api/v1/users', createUsersRouter(usersService, authenticate));
  app.use('/api/v1/categories', categoryRouters.publicRouter);
  app.use('/api/v1/admin/categories', categoryRouters.adminRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
