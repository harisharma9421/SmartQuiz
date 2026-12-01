import { Router, type RequestHandler } from 'express';
import { submitAttemptAnswerSchema } from '../../shared/index.js';
import { asyncHandler, sendSuccess } from '../../lib/http.js';
import { validateBody } from '../../middleware/validate.js';
import type { AttemptStore } from './attempts.store.js';

export function createAttemptsRouter(store: AttemptStore, authenticate: RequestHandler): Router {
  const router = Router();
  router.use(authenticate);

  router.get(
    '/mine',
    asyncHandler(async (req, res) => {
      const items = await store.listMyAttempts(req.user!.id);
      return sendSuccess(res, items);
    }),
  );

  router.get(
    '/:attemptId',
    asyncHandler(async (req, res) => {
      const active = await store.getActiveAttempt(req.user!.id, String(req.params.attemptId));
      return sendSuccess(res, active);
    }),
  );

  router.put(
    '/:attemptId/answers',
    validateBody(submitAttemptAnswerSchema),
    asyncHandler(async (req, res) => {
      const result = await store.saveAnswer(req.user!.id, String(req.params.attemptId), req.body);
      return sendSuccess(res, result);
    }),
  );

  router.post(
    '/:attemptId/submit',
    asyncHandler(async (req, res) => {
      const review = await store.submitAttempt(req.user!.id, String(req.params.attemptId));
      return sendSuccess(res, review);
    }),
  );

  router.post(
    '/:attemptId/abandon',
    asyncHandler(async (req, res) => {
      await store.abandonAttempt(req.user!.id, String(req.params.attemptId));
      return sendSuccess(res, { abandoned: true });
    }),
  );

  router.get(
    '/:attemptId/review',
    asyncHandler(async (req, res) => {
      const review = await store.getReview(req.user!, String(req.params.attemptId));
      return sendSuccess(res, review);
    }),
  );

  return router;
}
