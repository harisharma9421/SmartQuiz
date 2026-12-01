import { Router, type RequestHandler } from 'express';
import {
  forgotPasswordSchema,
  loginSchema,
  refreshSchema,
  registerSchema,
  resetPasswordSchema,
} from '../../shared/index.js';
import { validateBody } from '../../middleware/validate.js';
import { createAuthController } from './auth.controller.js';
import type { AuthService } from './auth.service.js';

export function createAuthRouter(
  authService: AuthService,
  authenticate: RequestHandler,
  authRateLimiter?: RequestHandler,
): Router {
  const router = Router();
  const controller = createAuthController(authService);
  const limit: RequestHandler = authRateLimiter ?? ((_req, _res, next) => next());

  router.post('/register', limit, validateBody(registerSchema), controller.register);
  router.post('/login', limit, validateBody(loginSchema), controller.login);
  router.post('/refresh', validateBody(refreshSchema), controller.refresh);
  router.post('/logout', authenticate, controller.logout);
  router.post('/forgot-password', limit, validateBody(forgotPasswordSchema), controller.forgotPassword);
  router.post('/reset-password', limit, validateBody(resetPasswordSchema), controller.resetPassword);
  router.get('/me', authenticate, controller.me);

  return router;
}
