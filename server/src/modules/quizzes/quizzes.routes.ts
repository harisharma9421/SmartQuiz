import { Router, type RequestHandler } from 'express';
import {
  bulkImportBankSchema,
  createBankItemSchema,
  createQuestionSchema,
  createQuizSchema,
  Difficulties,
  importBankQuestionsSchema,
  QuestionTypes,
  quizListQuerySchema,
  reorderQuestionsSchema,
  updateQuestionSchema,
  updateQuizSchema,
  type Difficulty,
  type QuestionBankItemDto,
  type QuestionType,
} from '../../shared/index.js';
import { Errors } from '../../lib/errors.js';
import { asyncHandler, sendSuccess } from '../../lib/http.js';
import { validateBody, validateQuery } from '../../middleware/validate.js';
import { assertOwnerOrAdmin, requireRoles } from '../roles/roles.guards.js';
import type { AttemptStore } from '../attempts/attempts.store.js';
import type { QuizStore } from './quizzes.store.js';

export function createQuizzesRouter(
  store: QuizStore,
  attemptStore: AttemptStore,
  authenticate: RequestHandler,
  optionalAuthenticate: RequestHandler,
): Router {
  const router = Router();

  // Public discovery
  router.get(
    '/',
    validateQuery(quizListQuerySchema),
    asyncHandler(async (req, res) => {
      const query = req.query as unknown as ReturnType<typeof quizListQuerySchema.parse>;
      const result = await store.listPublicQuizzes(query);
      return sendSuccess(res, result.items, 200, {
        page: query.page,
        limit: query.limit,
        total: result.total,
        totalPages: Math.max(1, Math.ceil(result.total / query.limit)),
      });
    }),
  );

  // Instructor/Admin own quizzes
  router.get(
    '/mine',
    authenticate,
    requireRoles('INSTRUCTOR', 'ADMIN'),
    validateQuery(quizListQuerySchema),
    asyncHandler(async (req, res) => {
      const query = req.query as unknown as ReturnType<typeof quizListQuerySchema.parse>;
      const result = await store.listInstructorQuizzes(req.user!.id, query);
      return sendSuccess(res, result.items, 200, {
        page: query.page,
        limit: query.limit,
        total: result.total,
        totalPages: Math.max(1, Math.ceil(result.total / query.limit)),
      });
    }),
  );

  router.post(
    '/',
    authenticate,
    requireRoles('INSTRUCTOR', 'ADMIN'),
    validateBody(createQuizSchema),
    asyncHandler(async (req, res) => {
      const created = await store.createQuiz(req.user!.id, req.body);
      return sendSuccess(res, created, 201);
    }),
  );

  router.get(
    '/:id',
    optionalAuthenticate,
    asyncHandler(async (req, res) => {
      const quiz = await store.findQuizById(String(req.params.id));
      if (!quiz) throw Errors.notFound('Quiz not found');
      if (quiz.status !== 'PUBLISHED' || !quiz.isPublic) {
        // Non-public drafts require auth owner/admin
        assertOwnerOrAdmin(req.user, quiz.creator.id);
      }
      return sendSuccess(res, quiz);
    }),
  );

  router.post(
    '/:quizId/attempts',
    authenticate,
    asyncHandler(async (req, res) => {
      const active = await attemptStore.startOrResume(req.user!.id, String(req.params.quizId));
      return sendSuccess(res, active, 201);
    }),
  );

  router.patch(
    '/:id',
    authenticate,
    requireRoles('INSTRUCTOR', 'ADMIN'),
    validateBody(updateQuizSchema),
    asyncHandler(async (req, res) => {
      const existing = await store.findQuizById(String(req.params.id));
      if (!existing) throw Errors.notFound('Quiz not found');
      assertOwnerOrAdmin(req.user, existing.creator.id);
      const updated = await store.updateQuiz(existing.id, req.body);
      return sendSuccess(res, updated);
    }),
  );

  router.post(
    '/:id/publish',
    authenticate,
    requireRoles('INSTRUCTOR', 'ADMIN'),
    asyncHandler(async (req, res) => {
      const existing = await store.findQuizById(String(req.params.id));
      if (!existing) throw Errors.notFound('Quiz not found');
      assertOwnerOrAdmin(req.user, existing.creator.id);

      const questions = await store.listQuizQuestions(existing.id);
      if (questions.length === 0) {
        throw Errors.validation('Quiz must contain at least 1 question before publishing');
      }
      for (const q of questions) {
        if (!q.options.some((o) => o.isCorrect)) {
          throw Errors.validation(`Question "${q.prompt.slice(0, 40)}" has no correct answer`);
        }
      }

      const published = await store.setQuizStatus(existing.id, 'PUBLISHED');
      return sendSuccess(res, published);
    }),
  );

  router.post(
    '/:id/archive',
    authenticate,
    requireRoles('INSTRUCTOR', 'ADMIN'),
    asyncHandler(async (req, res) => {
      const existing = await store.findQuizById(String(req.params.id));
      if (!existing) throw Errors.notFound('Quiz not found');
      assertOwnerOrAdmin(req.user, existing.creator.id);
      const archived = await store.setQuizStatus(existing.id, 'ARCHIVED');
      return sendSuccess(res, archived);
    }),
  );

  router.delete(
    '/:id',
    authenticate,
    requireRoles('INSTRUCTOR', 'ADMIN'),
    asyncHandler(async (req, res) => {
      const existing = await store.findQuizById(String(req.params.id));
      if (!existing) throw Errors.notFound('Quiz not found');
      assertOwnerOrAdmin(req.user, existing.creator.id);

      if (await store.quizHasAttemptsOrSessions(existing.id)) {
        throw Errors.conflict('Cannot delete a quiz with existing attempts or live sessions; archive it instead');
      }
      await store.deleteQuiz(existing.id);
      return sendSuccess(res, { deleted: true });
    }),
  );

  // Quiz Questions (Owner / Admin editor view)
  router.get(
    '/:quizId/questions',
    authenticate,
    requireRoles('INSTRUCTOR', 'ADMIN'),
    asyncHandler(async (req, res) => {
      const quiz = await store.findQuizById(String(req.params.quizId));
      if (!quiz) throw Errors.notFound('Quiz not found');
      assertOwnerOrAdmin(req.user, quiz.creator.id);
      const questions = await store.listQuizQuestions(quiz.id);
      return sendSuccess(res, questions);
    }),
  );

  router.post(
    '/:quizId/questions',
    authenticate,
    requireRoles('INSTRUCTOR', 'ADMIN'),
    validateBody(createQuestionSchema),
    asyncHandler(async (req, res) => {
      const quiz = await store.findQuizById(String(req.params.quizId));
      if (!quiz) throw Errors.notFound('Quiz not found');
      assertOwnerOrAdmin(req.user, quiz.creator.id);
      const created = await store.createQuestion(quiz.id, req.body);
      return sendSuccess(res, created, 201);
    }),
  );

  router.patch(
    '/:quizId/questions/:questionId',
    authenticate,
    requireRoles('INSTRUCTOR', 'ADMIN'),
    validateBody(updateQuestionSchema),
    asyncHandler(async (req, res) => {
      const quiz = await store.findQuizById(String(req.params.quizId));
      if (!quiz) throw Errors.notFound('Quiz not found');
      assertOwnerOrAdmin(req.user, quiz.creator.id);
      const existingQ = await store.findQuestionById(quiz.id, String(req.params.questionId));
      if (!existingQ) throw Errors.notFound('Question not found');
      const updated = await store.updateQuestion(quiz.id, existingQ.id, req.body);
      return sendSuccess(res, updated);
    }),
  );

  router.delete(
    '/:quizId/questions/:questionId',
    authenticate,
    requireRoles('INSTRUCTOR', 'ADMIN'),
    asyncHandler(async (req, res) => {
      const quiz = await store.findQuizById(String(req.params.quizId));
      if (!quiz) throw Errors.notFound('Quiz not found');
      assertOwnerOrAdmin(req.user, quiz.creator.id);
      const existingQ = await store.findQuestionById(quiz.id, String(req.params.questionId));
      if (!existingQ) throw Errors.notFound('Question not found');
      await store.deleteQuestion(quiz.id, existingQ.id);
      return sendSuccess(res, { deleted: true });
    }),
  );

  router.put(
    '/:quizId/questions/reorder',
    authenticate,
    requireRoles('INSTRUCTOR', 'ADMIN'),
    validateBody(reorderQuestionsSchema),
    asyncHandler(async (req, res) => {
      const quiz = await store.findQuizById(String(req.params.quizId));
      if (!quiz) throw Errors.notFound('Quiz not found');
      assertOwnerOrAdmin(req.user, quiz.creator.id);
      const reordered = await store.reorderQuestions(quiz.id, req.body.orderedIds);
      return sendSuccess(res, reordered);
    }),
  );

  router.post(
    '/:quizId/questions/import-bank',
    authenticate,
    requireRoles('INSTRUCTOR', 'ADMIN'),
    validateBody(importBankQuestionsSchema),
    asyncHandler(async (req, res) => {
      const quiz = await store.findQuizById(String(req.params.quizId));
      if (!quiz) throw Errors.notFound('Quiz not found');
      assertOwnerOrAdmin(req.user, quiz.creator.id);
      const imported = await store.importBankItemsToQuiz(
        quiz.id,
        req.user!.id,
        req.body.bankItemIds,
      );
      return sendSuccess(res, imported, 201);
    }),
  );

  router.get(
    '/:quizId/export',
    authenticate,
    requireRoles('INSTRUCTOR', 'ADMIN'),
    asyncHandler(async (req, res) => {
      const quiz = await store.findQuizById(String(req.params.quizId));
      if (!quiz) throw Errors.notFound('Quiz not found');
      assertOwnerOrAdmin(req.user, quiz.creator.id);
      const questions = await store.listQuizQuestions(quiz.id);
      return sendSuccess(res, {
        exportedAt: new Date().toISOString(),
        quiz: {
          id: quiz.id,
          title: quiz.title,
          description: quiz.description,
          category: quiz.category,
          difficulty: quiz.difficulty,
          status: quiz.status,
          timeLimitSec: quiz.timeLimitSec,
          defaultQuestionTimeSec: quiz.defaultQuestionTimeSec,
          passingScorePct: quiz.passingScorePct,
          shuffleQuestions: quiz.shuffleQuestions,
          shuffleOptions: quiz.shuffleOptions,
          showExplanations: quiz.showExplanations,
          tags: quiz.tags,
        },
        questions: questions.map((q) => ({
          type: q.type,
          prompt: q.prompt,
          explanation: q.explanation,
          mediaUrl: q.mediaUrl,
          points: q.points,
          timeLimitSec: q.timeLimitSec,
          options: q.options.map((o) => ({
            label: o.label,
            isCorrect: o.isCorrect,
          })),
        })),
      });
    }),
  );

  return router;
}

function escapeCsvCell(value: string | number | null | undefined): string {
  const str = value === null || value === undefined ? '' : String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function bankItemsToCsv(items: QuestionBankItemDto[]): string {
  const headers = [
    'prompt',
    'type',
    'difficulty',
    'categoryName',
    'points',
    'timeLimitSec',
    'explanation',
    'tags',
    'optionA',
    'optionB',
    'optionC',
    'optionD',
    'correctOptions',
  ];
  const lines = [headers.join(',')];
  for (const item of items) {
    const correctLetters = item.options
      .map((o, idx) => (o.isCorrect ? String.fromCharCode(65 + idx) : null))
      .filter((x): x is string => Boolean(x))
      .join('|');
    const row = [
      item.prompt,
      item.type,
      item.difficulty,
      item.categoryName,
      item.defaultPoints,
      item.defaultTimeLimitSec,
      item.explanation ?? '',
      item.tags.join('|'),
      item.options[0]?.label ?? '',
      item.options[1]?.label ?? '',
      item.options[2]?.label ?? '',
      item.options[3]?.label ?? '',
      correctLetters,
    ].map(escapeCsvCell);
    lines.push(row.join(','));
  }
  return lines.join('\r\n');
}

function parseBankFilters(query: Record<string, unknown>) {
  const difficultyRaw = typeof query.difficulty === 'string' ? query.difficulty : undefined;
  const typeRaw = typeof query.type === 'string' ? query.type : undefined;
  const difficulty =
    difficultyRaw && (Difficulties as readonly string[]).includes(difficultyRaw)
      ? (difficultyRaw as Difficulty)
      : undefined;
  const type =
    typeRaw && (QuestionTypes as readonly string[]).includes(typeRaw)
      ? (typeRaw as QuestionType)
      : undefined;
  return {
    q: typeof query.q === 'string' ? query.q : undefined,
    categoryId: typeof query.categoryId === 'string' ? query.categoryId : undefined,
    difficulty,
    type,
  };
}

export function createQuestionBankRouter(store: QuizStore, authenticate: RequestHandler): Router {
  const router = Router();
  router.use(authenticate, requireRoles('INSTRUCTOR', 'ADMIN'));

  router.get(
    '/',
    asyncHandler(async (req, res) => {
      const items = await store.listBankItems(
        req.user!.id,
        parseBankFilters(req.query as Record<string, unknown>),
      );
      return sendSuccess(res, items);
    }),
  );

  router.get(
    '/export',
    asyncHandler(async (req, res) => {
      const items = await store.listBankItems(
        req.user!.id,
        parseBankFilters(req.query as Record<string, unknown>),
      );
      const format = String(req.query.format ?? 'json').toLowerCase();
      if (format === 'csv') {
        const csv = bankItemsToCsv(items);
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', 'attachment; filename="quizpulse-question-bank.csv"');
        return res.status(200).send(csv);
      }
      return sendSuccess(res, {
        exportedAt: new Date().toISOString(),
        count: items.length,
        items: items.map((item) => ({
          categoryId: item.categoryId,
          categoryName: item.categoryName,
          type: item.type,
          difficulty: item.difficulty,
          prompt: item.prompt,
          explanation: item.explanation,
          mediaUrl: item.mediaUrl,
          points: item.defaultPoints,
          timeLimitSec: item.defaultTimeLimitSec,
          tags: item.tags,
          options: item.options.map((o) => ({ label: o.label, isCorrect: o.isCorrect })),
        })),
      });
    }),
  );

  router.post(
    '/import',
    validateBody(bulkImportBankSchema),
    asyncHandler(async (req, res) => {
      const created = await store.bulkImportBankItems(req.user!.id, req.body);
      return sendSuccess(res, { importedCount: created.length, items: created }, 201);
    }),
  );

  router.post(
    '/',
    validateBody(createBankItemSchema),
    asyncHandler(async (req, res) => {
      const created = await store.createBankItem(req.user!.id, req.body);
      return sendSuccess(res, created, 201);
    }),
  );

  router.patch(
    '/:id',
    validateBody(createBankItemSchema),
    asyncHandler(async (req, res) => {
      const updated = await store.updateBankItem(req.user!.id, String(req.params.id), req.body);
      if (!updated) throw Errors.notFound('Question bank item not found');
      return sendSuccess(res, updated);
    }),
  );

  router.delete(
    '/:id',
    asyncHandler(async (req, res) => {
      const deleted = await store.deleteBankItem(req.user!.id, String(req.params.id));
      if (!deleted) throw Errors.notFound('Question bank item not found');
      return sendSuccess(res, { deleted: true });
    }),
  );

  return router;
}
