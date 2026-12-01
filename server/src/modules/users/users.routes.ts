import { Router, type RequestHandler } from 'express';
import { changePasswordSchema, updateProfileSchema } from '../../shared/index.js';
import { Errors } from '../../lib/errors.js';
import { asyncHandler, sendSuccess } from '../../lib/http.js';
import { validateBody } from '../../middleware/validate.js';
import type { UsersService } from './users.service.js';

export function createUsersRouter(usersService: UsersService, authenticate: RequestHandler): Router {
  const router = Router();

  router.get(
    '/me/profile',
    authenticate,
    asyncHandler(async (req, res) => {
      if (!req.user) throw Errors.unauthorized();
      const profile = await usersService.getMyProfile(req.user.id);
      return sendSuccess(res, profile);
    }),
  );

  router.patch(
    '/me/profile',
    authenticate,
    validateBody(updateProfileSchema),
    asyncHandler(async (req, res) => {
      if (!req.user) throw Errors.unauthorized();
      const updated = await usersService.updateMyProfile(req.user.id, req.body);
      return sendSuccess(res, updated);
    }),
  );

  router.patch(
    '/me/password',
    authenticate,
    validateBody(changePasswordSchema),
    asyncHandler(async (req, res) => {
      if (!req.user) throw Errors.unauthorized();
      await usersService.changePassword(req.user.id, req.body);
      return sendSuccess(res, { passwordUpdated: true });
    }),
  );

  router.get(
    '/:username',
    asyncHandler(async (req, res) => {
      const username = String(req.params.username ?? '');
      const profile = await usersService.getPublicProfile(username);
      return sendSuccess(res, profile);
    }),
  );

  return router;
}
