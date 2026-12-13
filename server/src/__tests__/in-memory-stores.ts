import crypto from 'node:crypto';
import type {
  AttemptStatus,
  Difficulty,
  LiveSessionStatus,
  QuestionType,
  QuizStatus,
  ReportStatus,
  Role,
  UserStatus,
} from '@prisma/client';
import {
  calculateAttemptXp,
  calculateLevel,
  ErrorCodes,
  evaluateQuestionAnswer,
  getLevelProgress,
  type ActiveAttemptDto,
  type AttemptReviewDto,
  type AttemptSummaryDto,
  type BulkImportBankInput,
  type CreateBankItemInput,
  type CreateQuestionInput,
  type CreateQuizInput,
  type EditorQuestionDto,
  type EducationStatus,
  type GamificationSummaryDto,
  type GenderOption,
  type LeaderboardRowDto,
  type NotificationDto,
  type QuestionBankItemDto,
  type QuizListQuery,
  type QuizSummaryDto,
  type SubmitAttemptAnswerInput,
  type UpdateQuizInput,
  type XpTransactionDto,
} from '../shared/index.js';
import type { AppDependencies } from '../app.js';
import { Errors } from '../lib/errors.js';
import type {
  AdminStore,
  AdminUserDto,
  AuditLogDto,
  ContentReportDto,
} from '../modules/admin/admin.routes.js';
import type {
  AdminOverviewAnalyticsDto,
  AnalyticsStore,
  InstructorQuizAnalyticsDto,
  StudentAnalyticsDto,
} from '../modules/analytics/analytics.routes.js';
import type { AttemptStore } from '../modules/attempts/attempts.store.js';
import type {
  AuthRepository,
  PasswordResetRecord,
  RefreshTokenRecord,
  UserRecord,
} from '../modules/auth/auth.repository.js';
import type { GamificationStore } from '../modules/gamification/gamification.routes.js';
import type { NotificationStore } from '../modules/notifications/notifications.routes.js';
import type { CategoryRecord, CategoryRepository } from '../modules/quizzes/categories.routes.js';
import type { QuizStore } from '../modules/quizzes/quizzes.store.js';
import type { LiveRoomCoordinator } from '../modules/sessions/live.gateway.js';
import type {
  LiveSessionInitRecord,
  SessionStore,
  SessionSummaryDto,
} from '../modules/sessions/sessions.store.js';

export function createInMemoryTestDeps(overrides?: {
  getCoordinator?: () => LiveRoomCoordinator | null;
  checkPostgres?: () => Promise<boolean>;
  checkRedis?: () => Promise<boolean>;
}) {
  const users = new Map<string, UserRecord>();
  const refreshTokens = new Map<string, RefreshTokenRecord>();
  const resetTokens = new Map<string, PasswordResetRecord>();
  const auditLogs: AuditLogDto[] = [];
  const notifications: Array<NotificationDto & { userId: string }> = [];
  const xpTransactions: Array<XpTransactionDto & { userId: string; key: string }> = [];
  const userStreaks = new Map<string, { currentStreak: number; longestStreak: number; lastDate: string | null }>();
  const unlockedAchievements = new Map<string, Set<string>>();
  const achievements = [
    {
      id: crypto.randomUUID(),
      code: 'FIRST_QUIZ',
      name: 'First Spark',
      description: 'Complete your first quiz',
      icon: 'Zap',
      xpReward: 50,
    },
    {
      id: crypto.randomUUID(),
      code: 'PERFECT_SCORE',
      name: 'Precision Scholar',
      description: 'Score 100% accuracy',
      icon: 'Target',
      xpReward: 100,
    },
  ];

  const categories: CategoryRecord[] = [
    {
      id: crypto.randomUUID(),
      name: 'Computer Science',
      slug: 'computer-science',
      description: 'Systems and software',
      icon: 'Cpu',
      colorHex: '#4648d4',
      isActive: true,
    },
  ];

  const quizzes = new Map<
    string,
    {
      id: string;
      creatorId: string;
      categoryId: string;
      title: string;
      slug: string;
      description: string | null;
      difficulty: Difficulty;
      status: QuizStatus;
      isPublic: boolean;
      timeLimitSec: number | null;
      defaultQuestionTimeSec: number;
      passingScorePct: number;
      maxAttempts: number | null;
      shuffleQuestions: boolean;
      shuffleOptions: boolean;
      showExplanations: boolean;
      tags: string[];
      publishedAt: Date | null;
      createdAt: Date;
      updatedAt: Date;
      questions: EditorQuestionDto[];
    }
  >();

  const bankItems = new Map<string, QuestionBankItemDto>();
  const attempts = new Map<
    string,
    {
      id: string;
      quizId: string;
      userId: string;
      status: AttemptStatus;
      questionOrder: string[];
      score: number;
      maxScore: number;
      correctCount: number;
      totalQuestions: number;
      accuracyPct: number;
      passed: boolean;
      xpAwarded: number;
      startedAt: Date;
      expiresAt: Date | null;
      submittedAt: Date | null;
      durationSec: number | null;
      answers: Map<
        string,
        { selectedOptionIds: string[]; isCorrect: boolean; pointsAwarded: number; timeSpentSec: number }
      >;
    }
  >();

  const reports = new Map<string, ContentReportDto & { reporterId: string | null }>();
  const sessions = new Map<string, LiveSessionInitRecord & { createdAt: Date; endedAt: Date | null; participantCount: number }>();

  class InMemoryAuthRepositoryImpl implements AuthRepository {
    users = users;
    auditLogs = auditLogs;

    async findUserByEmailOrUsername(q: string) {
      const n = q.trim().toLowerCase();
      for (const u of users.values()) if (u.email === n || u.username === n) return u;
      return null;
    }
    async findUserById(id: string) {
      return users.get(id) ?? null;
    }
    async findUserByUsername(username: string) {
      const n = username.trim().toLowerCase();
      for (const u of users.values()) if (u.username === n) return u;
      return null;
    }
    async listUsernames() {
      return [...users.values()].map((u) => u.username);
    }
    async findExistingUsernames(usernames: string[]) {
      const lookup = new Set(usernames.map((u) => u.trim().toLowerCase()));
      return [...users.values()].filter((u) => lookup.has(u.username)).map((u) => u.username);
    }
    async findUserStatusById(id: string) {
      return users.get(id)?.status ?? null;
    }
    setUserStatus(id: string, status: UserStatus) {
      const u = users.get(id);
      if (u) users.set(id, { ...u, status });
    }
    setUserRole(id: string, role: Role) {
      const u = users.get(id);
      if (u) users.set(id, { ...u, role });
    }
    async createUser(input: {
      email: string;
      username: string;
      displayName: string;
      passwordHash: string;
      role: 'STUDENT' | 'INSTRUCTOR';
      status?: 'ACTIVE' | 'PENDING' | 'APPROVED' | 'REJECTED' | 'SUSPENDED';
    }) {
      const u: UserRecord = {
        id: crypto.randomUUID(),
        email: input.email,
        username: input.username,
        displayName: input.displayName,
        passwordHash: input.passwordHash,
        role: input.role,
        status: input.status ?? 'ACTIVE',
        avatarUrl: null,
        country: null,
        age: null,
        educationStatus: null,
        gender: null,
        quote: null,
        bio: null,
        preferences: {},
        totalXp: 0,
        level: 1,
        createdAt: new Date(),
      };
      users.set(u.id, u);
      userStreaks.set(u.id, { currentStreak: 0, longestStreak: 0, lastDate: null });
      return u;
    }
    async updateLastLogin() {}
    async updateProfile(
      userId: string,
      input: {
        email?: string;
        username?: string;
        displayName?: string;
        country?: string | null;
        age?: number | null;
        educationStatus?: EducationStatus | null;
        gender?: GenderOption | null;
        quote?: string | null;
        bio?: string | null;
        avatarUrl?: string | null;
        preferences?: Record<string, unknown>;
      },
    ) {
      const u = users.get(userId)!;
      if (input.username && input.username !== u.username) {
        for (const other of users.values()) {
          if (other.id !== userId && other.username === input.username) {
            const err = new Error('Unique constraint failed on username') as Error & { code?: string };
            err.code = 'P2002';
            throw err;
          }
        }
      }
      const definedPatch = Object.fromEntries(
        Object.entries(input).filter(([, v]) => v !== undefined),
      );
      const next = { ...u, ...definedPatch, preferences: input.preferences ?? u.preferences };
      users.set(userId, next);
      return next;
    }
    async updatePasswordAndRevokeTokens(userId: string, passwordHash: string) {
      const u = users.get(userId)!;
      users.set(userId, { ...u, passwordHash });
      const now = new Date();
      for (const t of refreshTokens.values()) if (t.userId === userId && !t.revokedAt) t.revokedAt = now;
    }
    async createRefreshToken(input: { userId: string; tokenHash: string; familyId: string; expiresAt: Date }) {
      const rec: RefreshTokenRecord = {
        id: crypto.randomUUID(),
        ...input,
        revokedAt: null,
        replacedById: null,
      };
      refreshTokens.set(rec.id, rec);
      return rec;
    }
    async findRefreshTokenByHash(hash: string) {
      for (const t of refreshTokens.values()) if (t.tokenHash === hash) return t;
      return null;
    }
    async rotateRefreshToken(params: {
      oldTokenId: string;
      newToken: { userId: string; tokenHash: string; familyId: string; expiresAt: Date };
      revokedAt: Date;
    }) {
      const created = await this.createRefreshToken(params.newToken);
      const old = refreshTokens.get(params.oldTokenId)!;
      old.revokedAt = params.revokedAt;
      old.replacedById = created.id;
      return created;
    }
    async revokeRefreshTokenFamily(familyId: string, revokedAt: Date) {
      for (const t of refreshTokens.values()) if (t.familyId === familyId && !t.revokedAt) t.revokedAt = revokedAt;
    }
    async createPasswordResetToken(input: { userId: string; tokenHash: string; expiresAt: Date }) {
      const r: PasswordResetRecord = { id: crypto.randomUUID(), ...input, usedAt: null };
      resetTokens.set(r.id, r);
    }
    async findPasswordResetByHash(hash: string) {
      for (const r of resetTokens.values()) if (r.tokenHash === hash) return r;
      return null;
    }
    async consumePasswordResetAndUpdatePassword(params: {
      resetTokenId: string;
      userId: string;
      passwordHash: string;
      usedAt: Date;
    }) {
      resetTokens.get(params.resetTokenId)!.usedAt = params.usedAt;
      await this.updatePasswordAndRevokeTokens(params.userId, params.passwordHash);
    }
    async writeAuditLog(input: {
      actorId: string | null;
      actorRole: Role | null;
      action: string;
      entityType: string;
      entityId?: string | null;
      metadata?: Record<string, unknown>;
      ipAddress?: string | null;
    }) {
      const actor = input.actorId ? users.get(input.actorId) : null;
      auditLogs.unshift({
        id: crypto.randomUUID(),
        actorUsername: actor?.username ?? null,
        actorRole: input.actorRole,
        action: input.action,
        entityType: input.entityType,
        entityId: input.entityId ?? null,
        metadata: input.metadata ?? {},
        ipAddress: input.ipAddress ?? null,
        createdAt: new Date().toISOString(),
      });
    }
  }

  class InMemoryCategoryRepositoryImpl implements CategoryRepository {
    items = categories;
    async list(includeInactive: boolean) {
      return includeInactive ? categories : categories.filter((c) => c.isActive);
    }
    async create(input: { name: string; slug: string; description?: string | null; icon?: string | null; colorHex?: string | null }) {
      const rec: CategoryRecord = {
        id: crypto.randomUUID(),
        name: input.name,
        slug: input.slug,
        description: input.description ?? null,
        icon: input.icon ?? null,
        colorHex: input.colorHex ?? null,
        isActive: true,
      };
      categories.push(rec);
      return rec;
    }
    async update(id: string, input: { name?: string; description?: string | null; icon?: string | null; colorHex?: string | null; isActive?: boolean }) {
      const found = categories.find((c) => c.id === id)!;
      Object.assign(found, input);
      return found;
    }
  }

  function toQuizSummary(q: NonNullable<ReturnType<typeof quizzes.get>>): QuizSummaryDto {
    const cat = categories.find((c) => c.id === q.categoryId) ?? categories[0]!;
    const creator = users.get(q.creatorId)!;
    const attemptCount = [...attempts.values()].filter((a) => a.quizId === q.id).length;
    return {
      id: q.id,
      title: q.title,
      slug: q.slug,
      description: q.description,
      difficulty: q.difficulty,
      status: q.status,
      isPublic: q.isPublic,
      timeLimitSec: q.timeLimitSec,
      defaultQuestionTimeSec: q.defaultQuestionTimeSec,
      passingScorePct: q.passingScorePct,
      maxAttempts: q.maxAttempts,
      shuffleQuestions: q.shuffleQuestions,
      shuffleOptions: q.shuffleOptions,
      showExplanations: q.showExplanations,
      tags: q.tags,
      questionCount: q.questions.length,
      totalPoints: q.questions.reduce((s, item) => s + item.points, 0),
      attemptCount,
      category: { id: cat.id, name: cat.name, slug: cat.slug, colorHex: cat.colorHex },
      creator: { id: creator.id, username: creator.username, displayName: creator.displayName },
      publishedAt: q.publishedAt ? q.publishedAt.toISOString() : null,
      createdAt: q.createdAt.toISOString(),
      updatedAt: q.updatedAt.toISOString(),
    };
  }

  const quizStore: QuizStore = {
    async listPublicQuizzes(query: QuizListQuery) {
      let list = [...quizzes.values()].filter((q) => q.status === 'PUBLISHED' && q.isPublic);
      if (query.q) {
        const needle = query.q.toLowerCase();
        list = list.filter((q) => q.title.toLowerCase().includes(needle));
      }
      if (query.difficulty) list = list.filter((q) => q.difficulty === query.difficulty);
      const mapped = list.map(toQuizSummary);
      return { items: mapped.slice((query.page - 1) * query.limit, query.page * query.limit), total: mapped.length };
    },
    async listInstructorQuizzes(creatorId: string, query: QuizListQuery) {
      const list = [...quizzes.values()].filter(
        (q) => q.creatorId === creatorId && (!query.status || q.status === query.status),
      );
      return { items: list.map(toQuizSummary), total: list.length };
    },
    async findQuizById(id: string) {
      const q = quizzes.get(id);
      return q ? toQuizSummary(q) : null;
    },
    async createQuiz(creatorId: string, input: CreateQuizInput) {
      const id = crypto.randomUUID();
      const now = new Date();
      quizzes.set(id, {
        id,
        creatorId,
        categoryId: input.categoryId,
        title: input.title,
        slug: `${input.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${id.slice(0, 6)}`,
        description: input.description ?? null,
        difficulty: input.difficulty,
        status: 'DRAFT',
        isPublic: input.isPublic,
        timeLimitSec: input.timeLimitSec ?? null,
        defaultQuestionTimeSec: input.defaultQuestionTimeSec,
        passingScorePct: input.passingScorePct,
        maxAttempts: input.maxAttempts ?? null,
        shuffleQuestions: input.shuffleQuestions,
        shuffleOptions: input.shuffleOptions,
        showExplanations: input.showExplanations,
        tags: input.tags,
        publishedAt: null,
        createdAt: now,
        updatedAt: now,
        questions: [],
      });
      return toQuizSummary(quizzes.get(id)!);
    },
    async updateQuiz(quizId: string, input: UpdateQuizInput) {
      const q = quizzes.get(quizId)!;
      Object.assign(q, input, { updatedAt: new Date() });
      return toQuizSummary(q);
    },
    async setQuizStatus(quizId: string, status: QuizStatus) {
      const q = quizzes.get(quizId)!;
      q.status = status;
      if (status === 'PUBLISHED') q.publishedAt = new Date();
      return toQuizSummary(q);
    },
    async deleteQuiz(quizId: string) {
      quizzes.delete(quizId);
    },
    async quizHasAttemptsOrSessions(quizId: string) {
      return [...attempts.values()].some((a) => a.quizId === quizId);
    },
    async listQuizQuestions(quizId: string) {
      return quizzes.get(quizId)?.questions ?? [];
    },
    async findQuestionById(quizId: string, questionId: string) {
      return quizzes.get(quizId)?.questions.find((q) => q.id === questionId) ?? null;
    },
    async createQuestion(quizId: string, input: CreateQuestionInput) {
      const quiz = quizzes.get(quizId)!;
      const q: EditorQuestionDto = {
        id: crypto.randomUUID(),
        quizId,
        bankItemId: null,
        type: input.type,
        prompt: input.prompt,
        explanation: input.explanation ?? null,
        mediaUrl: input.mediaUrl ?? null,
        points: input.points,
        timeLimitSec: input.timeLimitSec ?? null,
        orderIndex: quiz.questions.length,
        options: input.options.map((o, idx) => ({ id: crypto.randomUUID(), label: o.label, isCorrect: o.isCorrect, orderIndex: idx })),
      };
      quiz.questions.push(q);
      return q;
    },
    async updateQuestion(quizId: string, questionId: string, input: CreateQuestionInput) {
      const quiz = quizzes.get(quizId)!;
      const q = quiz.questions.find((item) => item.id === questionId)!;
      q.type = input.type;
      q.prompt = input.prompt;
      q.explanation = input.explanation ?? null;
      q.points = input.points;
      q.timeLimitSec = input.timeLimitSec ?? null;
      q.options = input.options.map((o, idx) => ({ id: crypto.randomUUID(), label: o.label, isCorrect: o.isCorrect, orderIndex: idx }));
      return q;
    },
    async deleteQuestion(quizId: string, questionId: string) {
      const quiz = quizzes.get(quizId)!;
      quiz.questions = quiz.questions.filter((q) => q.id !== questionId).map((q, idx) => ({ ...q, orderIndex: idx }));
    },
    async reorderQuestions(quizId: string, orderedIds: string[]) {
      const quiz = quizzes.get(quizId)!;
      const byId = new Map(quiz.questions.map((q) => [q.id, q]));
      quiz.questions = orderedIds.map((id, idx) => ({ ...byId.get(id)!, orderIndex: idx }));
      return quiz.questions;
    },
    async listBankItems(
      ownerId: string,
      filters: { q?: string; categoryId?: string; difficulty?: Difficulty; type?: QuestionType },
    ) {
      let list = [...bankItems.values()].filter((b) => b.ownerId === ownerId);
      if (filters.categoryId) list = list.filter((b) => b.categoryId === filters.categoryId);
      if (filters.difficulty) list = list.filter((b) => b.difficulty === filters.difficulty);
      if (filters.type) list = list.filter((b) => b.type === filters.type);
      if (filters.q) list = list.filter((b) => b.prompt.toLowerCase().includes(filters.q!.toLowerCase()));
      return list;
    },
    async createBankItem(ownerId: string, input: CreateBankItemInput) {
      const cat = categories.find((c) => c.id === input.categoryId) ?? categories[0]!;
      const item: QuestionBankItemDto = {
        id: crypto.randomUUID(),
        ownerId,
        categoryId: input.categoryId,
        categoryName: cat.name,
        type: input.type,
        difficulty: input.difficulty,
        prompt: input.prompt,
        explanation: input.explanation ?? null,
        mediaUrl: input.mediaUrl ?? null,
        defaultPoints: input.points,
        defaultTimeLimitSec: input.timeLimitSec ?? 30,
        tags: input.tags,
        options: input.options.map((o, idx) => ({ id: crypto.randomUUID(), label: o.label, isCorrect: o.isCorrect, orderIndex: idx })),
        createdAt: new Date().toISOString(),
      };
      bankItems.set(item.id, item);
      return item;
    },
    async bulkImportBankItems(ownerId: string, input: BulkImportBankInput) {
      const created: QuestionBankItemDto[] = [];
      for (let i = 0; i < input.items.length; i++) {
        const entry = input.items[i]!;
        const cat =
          (entry.categoryId ? categories.find((c) => c.id === entry.categoryId) : undefined) ??
          (entry.categorySlug ? categories.find((c) => c.slug === entry.categorySlug) : undefined) ??
          (input.defaultCategoryId ? categories.find((c) => c.id === input.defaultCategoryId) : undefined);
        if (!cat) {
          throw Errors.validation(`Item #${i + 1} is missing a valid categoryId or categorySlug`);
        }
        const item = await this.createBankItem(ownerId, {
          categoryId: cat.id,
          type: entry.type,
          difficulty: entry.difficulty,
          prompt: entry.prompt,
          explanation: entry.explanation,
          mediaUrl: entry.mediaUrl,
          points: entry.points,
          timeLimitSec: entry.timeLimitSec,
          tags: entry.tags,
          options: entry.options,
        });
        created.push(item);
      }
      return created;
    },
    async updateBankItem(ownerId: string, itemId: string, input: CreateBankItemInput) {
      const existing = bankItems.get(itemId);
      if (!existing || existing.ownerId !== ownerId) return null;
      Object.assign(existing, input);
      return existing;
    },
    async deleteBankItem(ownerId: string, itemId: string) {
      const existing = bankItems.get(itemId);
      if (!existing || existing.ownerId !== ownerId) return false;
      return bankItems.delete(itemId);
    },
    async importBankItemsToQuiz(quizId: string, ownerId: string, bankItemIds: string[]) {
      const quiz = quizzes.get(quizId)!;
      for (const bid of bankItemIds) {
        const b = bankItems.get(bid);
        if (!b || b.ownerId !== ownerId) continue;
        quiz.questions.push({
          id: crypto.randomUUID(),
          quizId,
          bankItemId: b.id,
          type: b.type,
          prompt: b.prompt,
          explanation: b.explanation,
          mediaUrl: b.mediaUrl,
          points: b.defaultPoints,
          timeLimitSec: b.defaultTimeLimitSec,
          orderIndex: quiz.questions.length,
          options: b.options.map((o, idx) => ({ id: crypto.randomUUID(), label: o.label, isCorrect: o.isCorrect, orderIndex: idx })),
        });
      }
      return quiz.questions;
    },
  };

  function buildActiveAttempt(attId: string): ActiveAttemptDto {
    const att = attempts.get(attId)!;
    const quiz = quizzes.get(att.quizId)!;
    const qMap = new Map(quiz.questions.map((q) => [q.id, q]));
    const savedAnswers: Record<string, string[]> = {};
    for (const [qId, ans] of att.answers.entries()) savedAnswers[qId] = ans.selectedOptionIds;
    return {
      id: att.id,
      quizId: att.quizId,
      quizTitle: quiz.title,
      quizDifficulty: quiz.difficulty,
      status: att.status,
      totalQuestions: att.totalQuestions,
      maxScore: att.maxScore,
      startedAt: att.startedAt.toISOString(),
      expiresAt: att.expiresAt ? att.expiresAt.toISOString() : null,
      remainingSec: att.expiresAt ? Math.max(0, Math.floor((att.expiresAt.getTime() - Date.now()) / 1000)) : null,
      questions: att.questionOrder.map((id) => {
        const q = qMap.get(id)!;
        return {
          id: q.id,
          type: q.type,
          prompt: q.prompt,
          mediaUrl: q.mediaUrl,
          points: q.points,
          timeLimitSec: q.timeLimitSec,
          options: q.options.map((o, idx) => ({ id: o.id, label: o.label, orderIndex: idx })),
        };
      }),
      savedAnswers,
    };
  }

  const attemptStore: AttemptStore = {
    async startOrResume(userId: string, quizId: string) {
      const quiz = quizzes.get(quizId);
      if (!quiz || quiz.status !== 'PUBLISHED') throw Errors.notFound('Published quiz not found');
      const existing = [...attempts.values()].find((a) => a.userId === userId && a.quizId === quizId && a.status === 'IN_PROGRESS');
      if (existing) return buildActiveAttempt(existing.id);

      const id = crypto.randomUUID();
      const now = new Date();
      attempts.set(id, {
        id,
        quizId,
        userId,
        status: 'IN_PROGRESS',
        questionOrder: quiz.questions.map((q) => q.id),
        score: 0,
        maxScore: quiz.questions.reduce((s, q) => s + q.points, 0),
        correctCount: 0,
        totalQuestions: quiz.questions.length,
        accuracyPct: 0,
        passed: false,
        xpAwarded: 0,
        startedAt: now,
        expiresAt: quiz.timeLimitSec ? new Date(now.getTime() + quiz.timeLimitSec * 1000) : null,
        submittedAt: null,
        durationSec: null,
        answers: new Map(),
      });
      return buildActiveAttempt(id);
    },
    async getActiveAttempt(userId: string, attemptId: string) {
      const att = attempts.get(attemptId);
      if (!att) throw Errors.notFound('Attempt not found');
      if (att.userId !== userId) throw Errors.forbidden();
      if (att.status !== 'IN_PROGRESS') throw Errors.conflict('Attempt already finalized', ErrorCodes.ATTEMPT_EXPIRED);
      return buildActiveAttempt(attemptId);
    },
    async listMyAttempts(userId: string): Promise<AttemptSummaryDto[]> {
      return [...attempts.values()]
        .filter((a) => a.userId === userId)
        .sort((a, b) => b.startedAt.getTime() - a.startedAt.getTime())
        .slice(0, 50)
        .map((a) => {
          const q = quizzes.get(a.quizId)!;
          const cat = categories.find((c) => c.id === q.categoryId) ?? categories[0]!;
          return {
            id: a.id,
            quizId: a.quizId,
            quizTitle: q.title,
            categoryName: cat.name,
            status: a.status,
            score: a.score,
            maxScore: a.maxScore,
            correctCount: a.correctCount,
            totalQuestions: a.totalQuestions,
            accuracyPct: a.accuracyPct,
            passed: a.passed,
            xpAwarded: a.xpAwarded,
            startedAt: a.startedAt.toISOString(),
            expiresAt: a.expiresAt ? a.expiresAt.toISOString() : null,
            submittedAt: a.submittedAt ? a.submittedAt.toISOString() : null,
            durationSec: a.durationSec,
          };
        });
    },
    async saveAnswer(userId: string, attemptId: string, input: SubmitAttemptAnswerInput) {
      const att = attempts.get(attemptId);
      if (!att) throw Errors.notFound('Attempt not found');
      if (att.userId !== userId) throw Errors.forbidden();
      if (att.status !== 'IN_PROGRESS') throw Errors.conflict('Attempt closed', ErrorCodes.ATTEMPT_EXPIRED);
      const quiz = quizzes.get(att.quizId)!;
      const q = quiz.questions.find((item) => item.id === input.questionId);
      if (!q) throw Errors.validation('Question not in attempt');
      const correctIds = q.options.filter((o) => o.isCorrect).map((o) => o.id);
      const isCorrect = evaluateQuestionAnswer(q.type, correctIds, input.selectedOptionIds);
      att.answers.set(q.id, {
        selectedOptionIds: input.selectedOptionIds,
        isCorrect,
        pointsAwarded: isCorrect ? q.points : 0,
        timeSpentSec: input.timeSpentSec,
      });
      return { saved: true as const };
    },
    async submitAttempt(userId: string, attemptId: string) {
      const att = attempts.get(attemptId);
      if (!att) throw Errors.notFound('Attempt not found');
      if (att.userId !== userId) throw Errors.forbidden();
      if (att.status === 'IN_PROGRESS') {
        const quiz = quizzes.get(att.quizId)!;
        att.score = [...att.answers.values()].reduce((s, a) => s + a.pointsAwarded, 0);
        att.correctCount = [...att.answers.values()].filter((a) => a.isCorrect).length;
        att.accuracyPct = att.totalQuestions > 0 ? Number(((att.correctCount / att.totalQuestions) * 100).toFixed(2)) : 0;
        att.passed = (att.maxScore > 0 ? (att.score / att.maxScore) * 100 : 0) >= quiz.passingScorePct;
        att.xpAwarded = calculateAttemptXp({
          correctCount: att.correctCount,
          totalQuestions: att.totalQuestions,
          passed: att.passed,
        });
        att.status = 'SUBMITTED';
        att.submittedAt = new Date();
        att.durationSec = 10;

        const user = users.get(userId)!;
        const key = `attempt:${att.id}:completion`;
        if (!xpTransactions.some((t) => t.key === key)) {
          xpTransactions.unshift({
            id: crypto.randomUUID(),
            userId,
            key,
            sourceType: 'ATTEMPT_COMPLETION',
            amount: att.xpAwarded,
            description: `Completed ${quiz.title}`,
            createdAt: new Date().toISOString(),
          });
          user.totalXp += att.xpAwarded;
          user.level = calculateLevel(user.totalXp);
          userStreaks.set(userId, { currentStreak: 1, longestStreak: 1, lastDate: new Date().toISOString().slice(0, 10) });

          const unlocked = unlockedAchievements.get(userId) ?? new Set<string>();
          for (const ach of achievements) {
            if (!unlocked.has(ach.id) && (ach.code === 'FIRST_QUIZ' || (ach.code === 'PERFECT_SCORE' && att.accuracyPct === 100))) {
              unlocked.add(ach.id);
              unlockedAchievements.set(userId, unlocked);
              user.totalXp += ach.xpReward;
              user.level = calculateLevel(user.totalXp);
              notifications.unshift({
                id: crypto.randomUUID(),
                userId,
                type: 'ACHIEVEMENT_UNLOCKED',
                title: `Badge Unlocked: ${ach.name}`,
                body: `Earned +${ach.xpReward} XP`,
                actionUrl: '/achievements',
                isRead: false,
                createdAt: new Date().toISOString(),
              });
            }
          }
        }
      }
      return this.getReview({ id: userId, role: 'STUDENT' }, attemptId);
    },
    async abandonAttempt(userId: string, attemptId: string) {
      const att = attempts.get(attemptId)!;
      if (att.userId !== userId) throw Errors.forbidden();
      att.status = 'ABANDONED';
    },
    async getReview(principal, attemptId): Promise<AttemptReviewDto> {
      const att = attempts.get(attemptId);
      if (!att) throw Errors.notFound('Attempt not found');
      const quiz = quizzes.get(att.quizId)!;
      if (principal.role !== 'ADMIN' && att.userId !== principal.id && quiz.creatorId !== principal.id) {
        throw Errors.forbidden();
      }
      if (att.status === 'IN_PROGRESS') throw Errors.conflict('Submit first');
      const cat = categories.find((c) => c.id === quiz.categoryId) ?? categories[0]!;
      return {
        id: att.id,
        quizId: att.quizId,
        quizTitle: quiz.title,
        categoryName: cat.name,
        status: att.status,
        score: att.score,
        maxScore: att.maxScore,
        correctCount: att.correctCount,
        totalQuestions: att.totalQuestions,
        accuracyPct: att.accuracyPct,
        passed: att.passed,
        xpAwarded: att.xpAwarded,
        startedAt: att.startedAt.toISOString(),
        expiresAt: att.expiresAt ? att.expiresAt.toISOString() : null,
        submittedAt: att.submittedAt ? att.submittedAt.toISOString() : null,
        durationSec: att.durationSec,
        showExplanations: quiz.showExplanations,
        items: quiz.questions.map((q) => {
          const ans = att.answers.get(q.id);
          return {
            questionId: q.id,
            type: q.type,
            prompt: q.prompt,
            points: q.points,
            explanation: quiz.showExplanations ? q.explanation : null,
            selectedOptionIds: ans?.selectedOptionIds ?? [],
            correctOptionIds: q.options.filter((o) => o.isCorrect).map((o) => o.id),
            isCorrect: ans?.isCorrect ?? false,
            pointsAwarded: ans?.pointsAwarded ?? 0,
            options: q.options.map((o) => ({ id: o.id, label: o.label, isCorrect: o.isCorrect })),
          };
        }),
      };
    },
  };

  class InMemorySessionStoreImpl implements SessionStore {
    async createSession(hostId: string, quizId: string, maxParticipants: number): Promise<LiveSessionInitRecord> {
      const quiz = quizzes.get(quizId)!;
      const id = crypto.randomUUID();
      const pinCode = String(crypto.randomInt(100000, 1000000));
      const rec = {
        id,
        pinCode,
        quizId,
        quizTitle: quiz.title,
        hostId,
        maxParticipants,
        status: 'LOBBY' as LiveSessionStatus,
        questions: quiz.questions.map((q) => ({
          id: q.id,
          type: q.type as QuestionType,
          prompt: q.prompt,
          mediaUrl: q.mediaUrl,
          explanation: q.explanation,
          points: q.points,
          timeLimitSec: q.timeLimitSec ?? quiz.defaultQuestionTimeSec,
          options: q.options.map((o) => ({ id: o.id, label: o.label, isCorrect: o.isCorrect })),
        })),
        createdAt: new Date(),
        endedAt: null,
        participantCount: 0,
      };
      sessions.set(id, rec);
      return rec;
    }
    async findSessionByPin(pin: string) {
      for (const s of sessions.values()) if (s.pinCode === pin) return s;
      return null;
    }
    async findSessionById(id: string): Promise<SessionSummaryDto | null> {
      const s = sessions.get(id);
      if (!s) return null;
      return {
        id: s.id,
        pinCode: s.pinCode,
        quizId: s.quizId,
        quizTitle: s.quizTitle,
        status: s.status,
        participantCount: s.participantCount,
        createdAt: s.createdAt.toISOString(),
        endedAt: s.endedAt ? s.endedAt.toISOString() : null,
      };
    }
    async listMySessions(hostId: string) {
      return [...sessions.values()]
        .filter((s) => s.hostId === hostId)
        .map((s) => ({
          id: s.id,
          pinCode: s.pinCode,
          quizId: s.quizId,
          quizTitle: s.quizTitle,
          status: s.status,
          participantCount: s.participantCount,
          createdAt: s.createdAt.toISOString(),
          endedAt: s.endedAt ? s.endedAt.toISOString() : null,
        }));
    }
    async listActivePublicSessions() {
      return [...sessions.values()]
        .filter((s) => s.status === 'LOBBY' || s.status === 'IN_PROGRESS')
        .map((s) => ({
          id: s.id,
          pinCode: s.pinCode,
          quizId: s.quizId,
          quizTitle: s.quizTitle,
          status: s.status,
          participantCount: s.participantCount,
          createdAt: s.createdAt.toISOString(),
          endedAt: null,
        }));
    }
    async persistSessionResults(params: { sessionId: string; status: 'COMPLETED' | 'CANCELLED'; participants: Array<{ id: string; userId: string | null; score: number }> }) {
      const s = sessions.get(params.sessionId);
      if (s) {
        s.status = params.status;
        s.endedAt = new Date();
        s.participantCount = params.participants.length;
      }
    }
  }

  const gamificationStore: GamificationStore = {
    async getSummary(userId: string): Promise<GamificationSummaryDto> {
      const u = users.get(userId)!;
      const streak = userStreaks.get(userId) ?? { currentStreak: 0, longestStreak: 0, lastDate: null };
      const unlocked = unlockedAchievements.get(userId) ?? new Set<string>();
      return {
        totalXp: u.totalXp,
        ...getLevelProgress(u.totalXp),
        streak: { currentStreak: streak.currentStreak, longestStreak: streak.longestStreak, lastActivityDate: streak.lastDate },
        achievements: achievements.map((a) => ({ ...a, unlocked: unlocked.has(a.id), unlockedAt: unlocked.has(a.id) ? new Date().toISOString() : null })),
      };
    },
    async getXpHistory(userId: string) {
      const items = xpTransactions.filter((t) => t.userId === userId);
      return { items, total: items.length };
    },
    async listAchievements() {
      return achievements;
    },
    async getGlobalLeaderboard(limit: number): Promise<LeaderboardRowDto[]> {
      return [...users.values()]
        .sort((a, b) => b.totalXp - a.totalXp)
        .slice(0, limit)
        .map((u, idx) => ({ rank: idx + 1, userId: u.id, username: u.username, displayName: u.displayName, totalXp: u.totalXp, level: u.level }));
    },
    async getWeeklyLeaderboard(limit: number) {
      return this.getGlobalLeaderboard(limit);
    },
  };

  const analyticsStore: AnalyticsStore = {
    async getStudentOverview(userId: string): Promise<StudentAnalyticsDto> {
      const list = [...attempts.values()].filter((a) => a.userId === userId && a.status === 'SUBMITTED');
      const totalQ = list.reduce((s, a) => s + a.totalQuestions, 0);
      const totalC = list.reduce((s, a) => s + a.correctCount, 0);
      return {
        totalAttempts: list.length,
        totalQuestionsAnswered: totalQ,
        totalCorrect: totalC,
        averageAccuracyPct: totalQ > 0 ? Number(((totalC / totalQ) * 100).toFixed(1)) : 0,
        passRatePct: list.length > 0 ? Number(((list.filter((a) => a.passed).length / list.length) * 100).toFixed(1)) : 0,
        categoryBreakdown: [],
        recentTrend: [],
      };
    },
    async getInstructorQuizAnalytics(principal, quizId): Promise<InstructorQuizAnalyticsDto> {
      const quiz = quizzes.get(quizId);
      if (!quiz) throw Errors.notFound('Quiz not found');
      if (principal.role !== 'ADMIN' && quiz.creatorId !== principal.id) throw Errors.forbidden();

      const completed = [...attempts.values()]
        .filter((a) => a.quizId === quizId && (a.status === 'SUBMITTED' || a.status === 'EXPIRED'))
        .sort(
          (a, b) =>
            (b.submittedAt ?? b.startedAt).getTime() - (a.submittedAt ?? a.startedAt).getTime(),
        );

      const totalAttempts = completed.length;
      const scorePcts = completed.map((a) => (a.maxScore > 0 ? (a.score / a.maxScore) * 100 : 0));
      const averageScorePct =
        totalAttempts > 0
          ? Number((scorePcts.reduce((s, p) => s + p, 0) / totalAttempts).toFixed(1))
          : 0;
      const passRatePct =
        totalAttempts > 0
          ? Number(((completed.filter((a) => a.passed).length / totalAttempts) * 100).toFixed(1))
          : 0;
      const averageDurationSec =
        totalAttempts > 0
          ? Math.round(completed.reduce((s, a) => s + (a.durationSec ?? 0), 0) / totalAttempts)
          : 0;

      const scoreDistribution = [
        { bucket: '0-39%', count: 0 },
        { bucket: '40-59%', count: 0 },
        { bucket: '60-79%', count: 0 },
        { bucket: '80-100%', count: 0 },
      ];
      for (const pct of scorePcts) {
        if (pct < 40) scoreDistribution[0]!.count += 1;
        else if (pct < 60) scoreDistribution[1]!.count += 1;
        else if (pct < 80) scoreDistribution[2]!.count += 1;
        else scoreDistribution[3]!.count += 1;
      }

      const questionStats = quiz.questions.map((q) => {
        let answered = 0;
        let correct = 0;
        let timeSum = 0;
        for (const att of completed) {
          const ans = att.answers.get(q.id);
          if (ans) {
            answered += 1;
            if (ans.isCorrect) correct += 1;
            timeSum += ans.timeSpentSec;
          }
        }
        return {
          questionId: q.id,
          prompt: q.prompt,
          answeredCount: answered,
          correctRatePct: answered > 0 ? Number(((correct / answered) * 100).toFixed(1)) : 0,
          avgTimeSpentSec: answered > 0 ? Math.round(timeSum / answered) : 0,
        };
      });

      const recentAttempts = completed.slice(0, 10).map((a) => {
        const u = users.get(a.userId);
        return {
          attemptId: a.id,
          displayName: u?.displayName ?? 'Learner',
          username: u?.username ?? 'learner',
          scorePct: a.maxScore > 0 ? Number(((a.score / a.maxScore) * 100).toFixed(1)) : 0,
          passed: a.passed,
          durationSec: a.durationSec ?? 0,
          submittedAt: (a.submittedAt ?? a.startedAt).toISOString(),
        };
      });

      return {
        quizId,
        quizTitle: quiz.title,
        quizStatus: quiz.status,
        difficulty: quiz.difficulty,
        passingScorePct: quiz.passingScorePct,
        totalAttempts,
        averageScorePct,
        passRatePct,
        averageDurationSec,
        scoreDistribution,
        questionStats,
        recentAttempts,
      };
    },
    async getAdminOverview(): Promise<AdminOverviewAnalyticsDto> {
      return {
        totalUsers: users.size,
        dailyActiveLearners: users.size,
        quizzesCompleted: [...attempts.values()].filter((a) => a.status === 'SUBMITTED').length,
        publishedQuizzes: [...quizzes.values()].filter((q) => q.status === 'PUBLISHED').length,
        liveRoomsToday: sessions.size,
        activeLiveRooms: [...sessions.values()].filter((s) => s.status === 'LOBBY' || s.status === 'IN_PROGRESS').length,
        openReports: [...reports.values()].filter((r) => r.status === 'OPEN').length,
      };
    },
  };

  const notificationStore: NotificationStore = {
    async listForUser(userId: string, unreadOnly: boolean) {
      const userNotifs = notifications.filter((n) => n.userId === userId);
      const items = unreadOnly ? userNotifs.filter((n) => !n.isRead) : userNotifs;
      return { items, unreadCount: userNotifs.filter((n) => !n.isRead).length };
    },
    async markRead(userId: string, id: string) {
      const found = notifications.find((n) => n.id === id && n.userId === userId);
      if (!found) return false;
      found.isRead = true;
      return true;
    },
    async markAllRead(userId: string) {
      for (const n of notifications) if (n.userId === userId) n.isRead = true;
    },
  };

  const adminStore: AdminStore = {
    async createReport(reporterId, input) {
      const rep = {
        id: crypto.randomUUID(),
        reporterId,
        targetType: input.targetType,
        targetQuizId: input.targetQuizId ?? null,
        targetQuizTitle: input.targetQuizId ? quizzes.get(input.targetQuizId)?.title ?? null : null,
        targetUserId: input.targetUserId ?? null,
        targetUsername: input.targetUserId ? users.get(input.targetUserId)?.username ?? null : null,
        reason: input.reason,
        details: input.details ?? null,
        status: 'OPEN' as ReportStatus,
        reporterUsername: users.get(reporterId)?.username ?? null,
        resolutionNote: null,
        createdAt: new Date().toISOString(),
        resolvedAt: null,
      };
      reports.set(rep.id, rep);
      return rep;
    },
    async listUsers(): Promise<AdminUserDto[]> {
      return [...users.values()].map((u) => ({
        id: u.id,
        email: u.email,
        username: u.username,
        displayName: u.displayName,
        role: u.role,
        status: u.status,
        totalXp: u.totalXp,
        level: u.level,
        createdAt: u.createdAt.toISOString(),
      }));
    },
    async updateUserStatus(actorId, actorRole, userId, status, reason) {
      const u = users.get(userId)!;
      u.status = status;
      await authRepo.writeAuditLog({ actorId, actorRole, action: 'USER_STATUS_CHANGED', entityType: 'User', entityId: userId, metadata: { status, reason } });
      return { ...u, createdAt: u.createdAt.toISOString() };
    },
    async updateUserRole(actorId, actorRole, userId, role, reason) {
      const u = users.get(userId)!;
      u.role = role;
      await authRepo.writeAuditLog({ actorId, actorRole, action: 'USER_ROLE_UPDATED', entityType: 'User', entityId: userId, metadata: { role, reason } });
      return { ...u, createdAt: u.createdAt.toISOString() };
    },
    async listQuizzes() {
      return [...quizzes.values()].map((q) => ({
        id: q.id,
        title: q.title,
        status: q.status,
        creatorUsername: users.get(q.creatorId)!.username,
        questionCount: q.questions.length,
      }));
    },
    async moderateQuiz(actorId, actorRole, quizId, status, reason) {
      const q = quizzes.get(quizId)!;
      q.status = status;
      await authRepo.writeAuditLog({ actorId, actorRole, action: 'QUIZ_MODERATED', entityType: 'Quiz', entityId: quizId, metadata: { status, reason } });
      return { id: q.id, status: q.status };
    },
    async listReports(status?: ReportStatus) {
      const all = [...reports.values()];
      return status ? all.filter((r) => r.status === status) : all;
    },
    async resolveReport(actorId, actorRole, reportId, status, resolutionNote) {
      const rep = reports.get(reportId)!;
      rep.status = status;
      rep.resolutionNote = resolutionNote;
      rep.resolvedAt = new Date().toISOString();
      await authRepo.writeAuditLog({ actorId, actorRole, action: `REPORT_${status}`, entityType: 'ContentReport', entityId: reportId });
      return rep;
    },
    async listAuditLogs(limit: number) {
      return auditLogs.slice(0, limit);
    },
  };

  const authRepo = new InMemoryAuthRepositoryImpl();
  const categoryRepo = new InMemoryCategoryRepositoryImpl();
  const sessionStore = new InMemorySessionStoreImpl();

  return {
    authRepo,
    categoryRepo,
    quizStore,
    attemptStore,
    sessionStore,
    gamificationStore,
    analyticsStore,
    notificationStore,
    adminStore,
    getLiveCoordinator: overrides?.getCoordinator,
    checkPostgres: overrides?.checkPostgres ?? (async () => true),
    checkRedis: overrides?.checkRedis ?? (async () => false),
    disableRateLimit: true,
  };
}
