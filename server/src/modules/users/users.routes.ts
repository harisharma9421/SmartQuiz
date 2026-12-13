import { Router, type RequestHandler } from 'express';
import {
  changePasswordSchema,
  updateProfileSchema,
  usernameAvailabilityQuerySchema,
} from '../../shared/index.js';
import { Errors } from '../../lib/errors.js';
import { asyncHandler, sendSuccess } from '../../lib/http.js';
import { sendEmailVerificationOtp } from '../../lib/mailer.js';
import { validateBody, validateQuery } from '../../middleware/validate.js';
import type { UsersService } from './users.service.js';

const emailOtpStore = new Map<string, { email: string; otp: string; expiresAt: number }>();

export function createUsersRouter(
  usersService: UsersService,
  authenticate: RequestHandler,
  optionalAuthenticate?: RequestHandler,
): Router {
  const router = Router();
  const maybeAuth: RequestHandler = optionalAuthenticate ?? ((_req, _res, next) => next());

  router.get(
    '/username-availability',
    maybeAuth,
    validateQuery(usernameAvailabilityQuerySchema),
    asyncHandler(async (req, res) => {
      const { username, fullName, country } = req.query as unknown as {
        username: string;
        fullName?: string;
        country?: string;
      };
      const result = await usersService.checkUsernameAvailability({
        requestedUsername: username,
        currentUserId: req.user?.id,
        fullName,
        country,
      });
      return sendSuccess(res, result);
    }),
  );

  router.get(
    '/me/profile',
    authenticate,
    asyncHandler(async (req, res) => {
      if (!req.user) throw Errors.unauthorized();
      const profile = await usersService.getMyProfile(req.user.id);
      return sendSuccess(res, profile);
    }),
  );

  router.post(
    '/me/email/send-otp',
    authenticate,
    asyncHandler(async (req, res) => {
      if (!req.user) throw Errors.unauthorized();
      const targetEmail = (typeof req.body?.email === 'string' ? req.body.email : req.user.email)?.trim();
      if (!targetEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(targetEmail)) {
        throw Errors.validation('Please provide a valid email address.');
      }
      const otp = String(Math.floor(100000 + Math.random() * 900000));
      emailOtpStore.set(req.user.id, {
        email: targetEmail.toLowerCase(),
        otp,
        expiresAt: Date.now() + 10 * 60 * 1000,
      });
      await sendEmailVerificationOtp(targetEmail, otp);
      return sendSuccess(res, { sent: true, email: targetEmail });
    }),
  );

  router.post(
    '/me/email/verify-otp',
    authenticate,
    asyncHandler(async (req, res) => {
      if (!req.user) throw Errors.unauthorized();
      const code = typeof req.body?.otp === 'string' ? req.body.otp.trim() : '';
      const record = emailOtpStore.get(req.user.id);
      if (!record || record.expiresAt < Date.now() || record.otp !== code) {
        throw Errors.validation('Invalid or expired verification code.');
      }
      emailOtpStore.delete(req.user.id);
      return sendSuccess(res, { verified: true, email: record.email });
    }),
  );

  router.post(
    '/me/avatar/signature',
    authenticate,
    asyncHandler(async (req, res) => {
      if (!req.user) throw Errors.unauthorized();
      const signaturePayload = usersService.createAvatarUploadSignature(req.user.id);
      return sendSuccess(res, signaturePayload);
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
