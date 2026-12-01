import { Router, type RequestHandler } from 'express';
import { createSessionSchema, pinCodeSchema } from '../../shared/index.js';
import { Errors } from '../../lib/errors.js';
import { asyncHandler, sendSuccess } from '../../lib/http.js';
import { validateBody } from '../../middleware/validate.js';
import type { QuizStore } from '../quizzes/quizzes.store.js';
import { requireRoles } from '../roles/roles.guards.js';
import type { LiveRoomCoordinator } from './live.gateway.js';
import type { SessionStore } from './sessions.store.js';

export function createSessionsRouter(
  sessionStore: SessionStore,
  quizStore: QuizStore,
  authenticate: RequestHandler,
  getCoordinator: () => LiveRoomCoordinator | null,
): Router {
  const router = Router();

  router.get(
    '/active',
    asyncHandler(async (_req, res) => {
      const coordinator = getCoordinator();
      const active = coordinator
        ? coordinator.getActiveSummaries()
        : await sessionStore.listActivePublicSessions();
      return sendSuccess(res, active);
    }),
  );

  router.get(
    '/mine',
    authenticate,
    requireRoles('INSTRUCTOR', 'ADMIN'),
    asyncHandler(async (req, res) => {
      const list = await sessionStore.listMySessions(req.user!.id);
      return sendSuccess(res, list);
    }),
  );

  router.get(
    '/pin/:pin',
    asyncHandler(async (req, res) => {
      const parsedPin = pinCodeSchema.safeParse(req.params.pin);
      if (!parsedPin.success) {
        throw Errors.validation('PIN must be a 6-digit code');
      }
      const coordinator = getCoordinator();
      const activeRoom = coordinator
        ? await coordinator.getOrLoadRoom(parsedPin.data)
        : null;
      const session = activeRoom?.session ?? (await sessionStore.findSessionByPin(parsedPin.data));
      if (!session) throw Errors.notFound('No active live room found for that PIN');

      return sendSuccess(res, {
        sessionId: session.id,
        pinCode: session.pinCode,
        quizId: session.quizId,
        quizTitle: session.quizTitle,
        hostId: session.hostId,
        status: session.status,
        participantCount: coordinator ? coordinator.getParticipantCount(session.pinCode) : 0,
      });
    }),
  );

  router.post(
    '/',
    authenticate,
    requireRoles('INSTRUCTOR', 'ADMIN'),
    validateBody(createSessionSchema),
    asyncHandler(async (req, res) => {
      const quiz = await quizStore.findQuizById(req.body.quizId);
      if (!quiz) throw Errors.notFound('Quiz not found');
      if (quiz.status !== 'PUBLISHED') {
        throw Errors.validation('Publish the quiz before hosting a live room');
      }
      if (quiz.questionCount === 0) {
        throw Errors.validation('Quiz must contain at least 1 question');
      }

      const session = await sessionStore.createSession(
        req.user!.id,
        quiz.id,
        req.body.maxParticipants,
      );
      getCoordinator()?.registerCreatedRoom(session);

      return sendSuccess(
        res,
        {
          id: session.id,
          pinCode: session.pinCode,
          quizId: session.quizId,
          quizTitle: session.quizTitle,
          status: session.status,
          questionCount: session.questions.length,
        },
        201,
      );
    }),
  );

  router.get(
    '/:sessionId',
    authenticate,
    asyncHandler(async (req, res) => {
      const summary = await sessionStore.findSessionById(String(req.params.sessionId));
      if (!summary) throw Errors.notFound('Live session not found');
      return sendSuccess(res, summary);
    }),
  );

  return router;
}
