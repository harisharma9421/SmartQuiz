import { Router, type RequestHandler } from 'express';
import type { PrismaClient } from '@prisma/client';
import type { Role } from '../../shared/index.js';
import { Errors } from '../../lib/errors.js';
import { asyncHandler, sendSuccess } from '../../lib/http.js';
import { assertOwnerOrAdmin, requireRoles } from '../roles/roles.guards.js';

export interface StudentAnalyticsDto {
  totalAttempts: number;
  totalQuestionsAnswered: number;
  totalCorrect: number;
  averageAccuracyPct: number;
  passRatePct: number;
  categoryBreakdown: Array<{ category: string; attempts: number; averageAccuracyPct: number }>;
  recentTrend: Array<{ date: string; accuracyPct: number; quizTitle: string }>;
}

export interface InstructorQuizAnalyticsDto {
  quizId: string;
  quizTitle: string;
  quizStatus: string;
  difficulty: string;
  passingScorePct: number;
  totalAttempts: number;
  averageScorePct: number;
  passRatePct: number;
  averageDurationSec: number;
  scoreDistribution: Array<{ bucket: string; count: number }>;
  questionStats: Array<{
    questionId: string;
    prompt: string;
    answeredCount: number;
    correctRatePct: number;
    avgTimeSpentSec: number;
  }>;
  recentAttempts: Array<{
    attemptId: string;
    displayName: string;
    username: string;
    scorePct: number;
    passed: boolean;
    durationSec: number;
    submittedAt: string;
  }>;
}

export interface AdminOverviewAnalyticsDto {
  totalUsers: number;
  dailyActiveLearners: number;
  quizzesCompleted: number;
  publishedQuizzes: number;
  liveRoomsToday: number;
  activeLiveRooms: number;
  openReports: number;
}

export interface AnalyticsStore {
  getStudentOverview(userId: string, days: number): Promise<StudentAnalyticsDto>;
  getInstructorQuizAnalytics(
    principal: { id: string; role: Role },
    quizId: string,
  ): Promise<InstructorQuizAnalyticsDto>;
  getAdminOverview(): Promise<AdminOverviewAnalyticsDto>;
}

export class PrismaAnalyticsStore implements AnalyticsStore {
  constructor(private readonly prisma: PrismaClient) {}

  async getStudentOverview(userId: string, days: number): Promise<StudentAnalyticsDto> {
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
    const attempts = await this.prisma.attempt.findMany({
      where: {
        userId,
        status: { in: ['SUBMITTED', 'EXPIRED'] },
        submittedAt: { gte: since },
      },
      select: {
        totalQuestions: true,
        correctCount: true,
        accuracyPct: true,
        passed: true,
        submittedAt: true,
        startedAt: true,
        quiz: {
          select: {
            title: true,
            category: { select: { name: true } },
          },
        },
      },
      orderBy: { submittedAt: 'asc' },
    });

    const totalAttempts = attempts.length;
    const totalQuestionsAnswered = attempts.reduce((s, a) => s + a.totalQuestions, 0);
    const totalCorrect = attempts.reduce((s, a) => s + a.correctCount, 0);
    const averageAccuracyPct =
      totalQuestionsAnswered > 0
        ? Number(((totalCorrect / totalQuestionsAnswered) * 100).toFixed(1))
        : 0;
    const passCount = attempts.filter((a) => a.passed).length;
    const passRatePct =
      totalAttempts > 0 ? Number(((passCount / totalAttempts) * 100).toFixed(1)) : 0;

    const byCat = new Map<string, { attempts: number; accSum: number }>();
    for (const a of attempts) {
      const cat = a.quiz.category.name;
      const prev = byCat.get(cat) ?? { attempts: 0, accSum: 0 };
      prev.attempts += 1;
      prev.accSum += Number(a.accuracyPct);
      byCat.set(cat, prev);
    }

    return {
      totalAttempts,
      totalQuestionsAnswered,
      totalCorrect,
      averageAccuracyPct,
      passRatePct,
      categoryBreakdown: [...byCat.entries()].map(([category, v]) => ({
        category,
        attempts: v.attempts,
        averageAccuracyPct: Number((v.accSum / v.attempts).toFixed(1)),
      })),
      recentTrend: attempts.slice(-10).map((a) => ({
        date: (a.submittedAt ?? a.startedAt).toISOString().slice(0, 10),
        accuracyPct: Number(a.accuracyPct),
        quizTitle: a.quiz.title,
      })),
    };
  }

  async getInstructorQuizAnalytics(
    principal: { id: string; role: Role },
    quizId: string,
  ): Promise<InstructorQuizAnalyticsDto> {
    const quiz = await this.prisma.quiz.findUnique({
      where: { id: quizId },
      select: {
        id: true,
        title: true,
        creatorId: true,
        status: true,
        difficulty: true,
        passingScorePct: true,
        questions: {
          orderBy: { orderIndex: 'asc' },
          select: { id: true, prompt: true },
        },
      },
    });
    if (!quiz) throw Errors.notFound('Quiz not found');
    assertOwnerOrAdmin(principal, quiz.creatorId);

    const [attempts, answerAggs] = await Promise.all([
      this.prisma.attempt.findMany({
        where: { quizId, status: { in: ['SUBMITTED', 'EXPIRED'] } },
        select: {
          id: true,
          score: true,
          maxScore: true,
          passed: true,
          durationSec: true,
          submittedAt: true,
          startedAt: true,
          user: { select: { displayName: true, username: true } },
        },
        orderBy: { submittedAt: 'desc' },
      }),
      this.prisma.attemptAnswer.groupBy({
        by: ['questionId', 'isCorrect'],
        where: {
          attempt: {
            quizId,
            status: { in: ['SUBMITTED', 'EXPIRED'] },
          },
        },
        _count: { _all: true },
        _avg: { timeSpentSec: true },
      }),
    ]);

    const totalAttempts = attempts.length;
    const scorePcts = attempts.map((a) => (a.maxScore > 0 ? (a.score / a.maxScore) * 100 : 0));
    const avgScorePct =
      totalAttempts > 0
        ? Number((scorePcts.reduce((s, p) => s + p, 0) / totalAttempts).toFixed(1))
        : 0;
    const passRatePct =
      totalAttempts > 0
        ? Number(((attempts.filter((a) => a.passed).length / totalAttempts) * 100).toFixed(1))
        : 0;
    const avgDurationSec =
      totalAttempts > 0
        ? Math.round(attempts.reduce((s, a) => s + (a.durationSec ?? 0), 0) / totalAttempts)
        : 0;

    const buckets = [
      { bucket: '0-39%', count: 0 },
      { bucket: '40-59%', count: 0 },
      { bucket: '60-79%', count: 0 },
      { bucket: '80-100%', count: 0 },
    ];
    for (const pct of scorePcts) {
      if (pct < 40) buckets[0]!.count += 1;
      else if (pct < 60) buckets[1]!.count += 1;
      else if (pct < 80) buckets[2]!.count += 1;
      else buckets[3]!.count += 1;
    }

    const qAggMap = new Map<string, { total: number; correct: number; timeSum: number }>();
    for (const row of answerAggs) {
      const entry = qAggMap.get(row.questionId) ?? { total: 0, correct: 0, timeSum: 0 };
      const cnt = row._count._all;
      entry.total += cnt;
      if (row.isCorrect) entry.correct += cnt;
      entry.timeSum += (row._avg.timeSpentSec ?? 0) * cnt;
      qAggMap.set(row.questionId, entry);
    }

    const questionStats = quiz.questions.map((q) => {
      const agg = qAggMap.get(q.id);
      const answered = agg?.total ?? 0;
      const correct = agg?.correct ?? 0;
      return {
        questionId: q.id,
        prompt: q.prompt,
        answeredCount: answered,
        correctRatePct: answered > 0 ? Number(((correct / answered) * 100).toFixed(1)) : 0,
        avgTimeSpentSec: answered > 0 ? Math.round((agg?.timeSum ?? 0) / answered) : 0,
      };
    });

    const recentAttempts = attempts.slice(0, 10).map((a) => ({
      attemptId: a.id,
      displayName: a.user.displayName,
      username: a.user.username,
      scorePct: a.maxScore > 0 ? Number(((a.score / a.maxScore) * 100).toFixed(1)) : 0,
      passed: a.passed,
      durationSec: a.durationSec ?? 0,
      submittedAt: (a.submittedAt ?? a.startedAt).toISOString(),
    }));

    return {
      quizId: quiz.id,
      quizTitle: quiz.title,
      quizStatus: quiz.status,
      difficulty: quiz.difficulty,
      passingScorePct: quiz.passingScorePct,
      totalAttempts,
      averageScorePct: avgScorePct,
      passRatePct,
      averageDurationSec: avgDurationSec,
      scoreDistribution: buckets,
      questionStats,
      recentAttempts,
    };
  }

  async getAdminOverview(): Promise<AdminOverviewAnalyticsDto> {
    const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const [
      totalUsers,
      dailyActiveLearners,
      quizzesCompleted,
      publishedQuizzes,
      liveRoomsToday,
      activeLiveRooms,
      openReports,
    ] = await Promise.all([
      this.prisma.user.count(),
      this.prisma.user.count({ where: { lastLoginAt: { gte: oneDayAgo } } }),
      this.prisma.attempt.count({ where: { status: { in: ['SUBMITTED', 'EXPIRED'] } } }),
      this.prisma.quiz.count({ where: { status: 'PUBLISHED' } }),
      this.prisma.liveSession.count({ where: { createdAt: { gte: oneDayAgo } } }),
      this.prisma.liveSession.count({ where: { status: { in: ['LOBBY', 'IN_PROGRESS'] } } }),
      this.prisma.contentReport.count({ where: { status: { in: ['OPEN', 'UNDER_REVIEW'] } } }),
    ]);

    return {
      totalUsers,
      dailyActiveLearners,
      quizzesCompleted,
      publishedQuizzes,
      liveRoomsToday,
      activeLiveRooms,
      openReports,
    };
  }
}

export function createAnalyticsRouter(store: AnalyticsStore, authenticate: RequestHandler): Router {
  const router = Router();
  router.use(authenticate);

  router.get(
    '/student/overview',
    asyncHandler(async (req, res) => {
      const days = Math.min(365, Math.max(1, Number(req.query.days ?? 30) || 30));
      const data = await store.getStudentOverview(req.user!.id, days);
      return sendSuccess(res, data);
    }),
  );

  router.get(
    '/instructor/quizzes/:quizId',
    requireRoles('INSTRUCTOR', 'ADMIN'),
    asyncHandler(async (req, res) => {
      const data = await store.getInstructorQuizAnalytics(req.user!, String(req.params.quizId));
      return sendSuccess(res, data);
    }),
  );

  router.get(
    '/admin/overview',
    requireRoles('ADMIN', 'SUPER_ADMIN'),
    asyncHandler(async (_req, res) => {
      const data = await store.getAdminOverview();
      return sendSuccess(res, data);
    }),
  );

  return router;
}
