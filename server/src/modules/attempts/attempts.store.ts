import type { PrismaClient } from '@prisma/client';
import {
  calculateAttemptXp,
  calculateLevel,
  ErrorCodes,
  evaluateQuestionAnswer,
  type ActiveAttemptDto,
  type AttemptReviewDto,
  type AttemptSummaryDto,
  type SubmitAttemptAnswerInput,
} from '../../shared/index.js';
import { Errors } from '../../lib/errors.js';

export interface AttemptStore {
  startOrResume(userId: string, quizId: string): Promise<ActiveAttemptDto>;
  getActiveAttempt(userId: string, attemptId: string): Promise<ActiveAttemptDto>;
  listMyAttempts(userId: string): Promise<AttemptSummaryDto[]>;
  saveAnswer(userId: string, attemptId: string, input: SubmitAttemptAnswerInput): Promise<{ saved: true }>;
  submitAttempt(userId: string, attemptId: string): Promise<AttemptReviewDto>;
  abandonAttempt(userId: string, attemptId: string): Promise<void>;
  getReview(
    principal: { id: string; role: string },
    attemptId: string,
  ): Promise<AttemptReviewDto>;
}

function shuffleArray<T>(items: readonly T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j]!, arr[i]!];
  }
  return arr;
}

function utcDayString(d: Date): string {
  return d.toISOString().slice(0, 10);
}

const ATTEMPT_GRACE_MS = 3000;

export class PrismaAttemptStore implements AttemptStore {
  constructor(private readonly prisma: PrismaClient) {}

  private async expireIfOverdue(attempt: {
    id: string;
    status: string;
    expiresAt: Date | null;
  }): Promise<boolean> {
    if (
      attempt.status === 'IN_PROGRESS' &&
      attempt.expiresAt &&
      Date.now() > attempt.expiresAt.getTime() + ATTEMPT_GRACE_MS
    ) {
      await this.finalizeAttemptInternal(attempt.id, 'EXPIRED');
      return true;
    }
    return false;
  }

  private async buildActiveDto(attemptId: string): Promise<ActiveAttemptDto> {
    const attempt = await this.prisma.attempt.findUniqueOrThrow({
      where: { id: attemptId },
      include: {
        quiz: {
          include: {
            questions: {
              include: {
                options: { orderBy: { orderIndex: 'asc' } },
              },
            },
          },
        },
        answers: true,
      },
    });

    const optionOrders = (attempt.optionOrders ?? {}) as Record<string, string[]>;
    const questionById = new Map(attempt.quiz.questions.map((q) => [q.id, q]));

    const orderedQuestions = attempt.questionOrder
      .map((qId) => questionById.get(qId))
      .filter((q): q is NonNullable<typeof q> => Boolean(q))
      .map((q) => {
        const orderIds = optionOrders[q.id];
        const optionMap = new Map(q.options.map((o) => [o.id, o]));
        const orderedOpts = orderIds
          ? orderIds
              .map((oId) => optionMap.get(oId))
              .filter((o): o is NonNullable<typeof o> => Boolean(o))
          : q.options;

        // Explicitly strip isCorrect and explanation
        return {
          id: q.id,
          type: q.type,
          prompt: q.prompt,
          mediaUrl: q.mediaUrl,
          points: q.points,
          timeLimitSec: q.timeLimitSec,
          options: orderedOpts.map((opt, idx) => ({
            id: opt.id,
            label: opt.label,
            orderIndex: idx,
          })),
        };
      });

    const savedAnswers: Record<string, string[]> = {};
    for (const ans of attempt.answers) {
      savedAnswers[ans.questionId] = ans.selectedOptionIds;
    }

    const remainingSec = attempt.expiresAt
      ? Math.max(0, Math.floor((attempt.expiresAt.getTime() - Date.now()) / 1000))
      : null;

    return {
      id: attempt.id,
      quizId: attempt.quizId,
      quizTitle: attempt.quiz.title,
      quizDifficulty: attempt.quiz.difficulty,
      status: attempt.status,
      totalQuestions: attempt.totalQuestions,
      maxScore: attempt.maxScore,
      startedAt: attempt.startedAt.toISOString(),
      expiresAt: attempt.expiresAt ? attempt.expiresAt.toISOString() : null,
      remainingSec,
      questions: orderedQuestions,
      savedAnswers,
    };
  }

  async startOrResume(userId: string, quizId: string): Promise<ActiveAttemptDto> {
    const quiz = await this.prisma.quiz.findUnique({
      where: { id: quizId },
      include: {
        questions: {
          orderBy: { orderIndex: 'asc' },
          include: { options: { orderBy: { orderIndex: 'asc' } } },
        },
      },
    });
    if (!quiz || quiz.status !== 'PUBLISHED') {
      throw Errors.notFound('Published quiz not found');
    }
    if (quiz.questions.length === 0) {
      throw Errors.validation('This quiz has no questions available');
    }

    const existing = await this.prisma.attempt.findFirst({
      where: { userId, quizId, status: 'IN_PROGRESS' },
      orderBy: { startedAt: 'desc' },
    });

    if (existing) {
      const expired = await this.expireIfOverdue(existing);
      if (!expired) {
        return this.buildActiveDto(existing.id);
      }
    }

    if (quiz.maxAttempts !== null) {
      const priorCount = await this.prisma.attempt.count({
        where: { userId, quizId, status: { in: ['SUBMITTED', 'EXPIRED'] } },
      });
      if (priorCount >= quiz.maxAttempts) {
        throw Errors.conflict(`Maximum allowed attempts (${quiz.maxAttempts}) reached for this quiz`);
      }
    }

    const orderedQuestions = quiz.shuffleQuestions
      ? shuffleArray(quiz.questions)
      : quiz.questions;

    const questionOrder = orderedQuestions.map((q) => q.id);
    const optionOrders: Record<string, string[]> = {};
    for (const q of orderedQuestions) {
      const opts = quiz.shuffleOptions ? shuffleArray(q.options) : q.options;
      optionOrders[q.id] = opts.map((o) => o.id);
    }

    const maxScore = quiz.questions.reduce((acc, q) => acc + q.points, 0);
    const now = new Date();
    const expiresAt = quiz.timeLimitSec ? new Date(now.getTime() + quiz.timeLimitSec * 1000) : null;

    const created = await this.prisma.attempt.create({
      data: {
        quizId: quiz.id,
        userId,
        status: 'IN_PROGRESS',
        questionOrder,
        optionOrders,
        maxScore,
        totalQuestions: quiz.questions.length,
        startedAt: now,
        expiresAt,
      },
    });

    return this.buildActiveDto(created.id);
  }

  async getActiveAttempt(userId: string, attemptId: string): Promise<ActiveAttemptDto> {
    const attempt = await this.prisma.attempt.findUnique({ where: { id: attemptId } });
    if (!attempt) throw Errors.notFound('Attempt not found');
    if (attempt.userId !== userId) throw Errors.forbidden();

    await this.expireIfOverdue(attempt);
    const refreshed = await this.prisma.attempt.findUniqueOrThrow({ where: { id: attemptId } });
    if (refreshed.status !== 'IN_PROGRESS') {
      throw Errors.conflict(`Attempt is already ${refreshed.status}`, ErrorCodes.ATTEMPT_EXPIRED);
    }
    return this.buildActiveDto(attemptId);
  }

  async listMyAttempts(userId: string): Promise<AttemptSummaryDto[]> {
    const rows = await this.prisma.attempt.findMany({
      where: { userId },
      select: {
        id: true,
        quizId: true,
        status: true,
        score: true,
        maxScore: true,
        correctCount: true,
        totalQuestions: true,
        accuracyPct: true,
        passed: true,
        xpAwarded: true,
        startedAt: true,
        expiresAt: true,
        submittedAt: true,
        durationSec: true,
        quiz: {
          select: {
            title: true,
            category: { select: { name: true } },
          },
        },
      },
      orderBy: { startedAt: 'desc' },
      take: 50,
    });

    return rows.map((row) => ({
      id: row.id,
      quizId: row.quizId,
      quizTitle: row.quiz.title,
      categoryName: row.quiz.category.name,
      status: row.status,
      score: row.score,
      maxScore: row.maxScore,
      correctCount: row.correctCount,
      totalQuestions: row.totalQuestions,
      accuracyPct: Number(row.accuracyPct),
      passed: row.passed,
      xpAwarded: row.xpAwarded,
      startedAt: row.startedAt.toISOString(),
      expiresAt: row.expiresAt ? row.expiresAt.toISOString() : null,
      submittedAt: row.submittedAt ? row.submittedAt.toISOString() : null,
      durationSec: row.durationSec,
    }));
  }

  async saveAnswer(
    userId: string,
    attemptId: string,
    input: SubmitAttemptAnswerInput,
  ): Promise<{ saved: true }> {
    const attempt = await this.prisma.attempt.findUnique({
      where: { id: attemptId },
      include: {
        quiz: {
          include: {
            questions: { include: { options: true } },
          },
        },
      },
    });

    if (!attempt) throw Errors.notFound('Attempt not found');
    if (attempt.userId !== userId) throw Errors.forbidden();
    if (attempt.status !== 'IN_PROGRESS') {
      throw Errors.conflict('Attempt is no longer active', ErrorCodes.ATTEMPT_EXPIRED);
    }

    if (await this.expireIfOverdue(attempt)) {
      throw Errors.conflict('Quiz attempt timer has expired', ErrorCodes.ATTEMPT_EXPIRED);
    }

    const question = attempt.quiz.questions.find((q) => q.id === input.questionId);
    if (!question) {
      throw Errors.validation('Question does not belong to this quiz attempt');
    }

    const validOptionIds = new Set(question.options.map((o) => o.id));
    for (const selectedId of input.selectedOptionIds) {
      if (!validOptionIds.has(selectedId)) {
        throw Errors.validation('Selected option does not belong to this question');
      }
    }

    const correctOptionIds = question.options.filter((o) => o.isCorrect).map((o) => o.id);
    const isCorrect = evaluateQuestionAnswer(
      question.type,
      correctOptionIds,
      input.selectedOptionIds,
    );
    const pointsAwarded = isCorrect ? question.points : 0;

    await this.prisma.attemptAnswer.upsert({
      where: { attemptId_questionId: { attemptId, questionId: question.id } },
      update: {
        selectedOptionIds: input.selectedOptionIds,
        isCorrect,
        pointsAwarded,
        timeSpentSec: input.timeSpentSec,
        answeredAt: new Date(),
      },
      create: {
        attemptId,
        questionId: question.id,
        selectedOptionIds: input.selectedOptionIds,
        isCorrect,
        pointsAwarded,
        timeSpentSec: input.timeSpentSec,
      },
    });

    return { saved: true };
  }

  private async finalizeAttemptInternal(
    attemptId: string,
    targetStatus: 'SUBMITTED' | 'EXPIRED',
  ): Promise<void> {
    const now = new Date();

    await this.prisma.$transaction(async (tx) => {
      const attempt = await tx.attempt.findUnique({
        where: { id: attemptId },
        include: { quiz: true, answers: true },
      });
      if (!attempt || attempt.status !== 'IN_PROGRESS') return;

      const score = attempt.answers.reduce((sum, a) => sum + a.pointsAwarded, 0);
      const correctCount = attempt.answers.filter((a) => a.isCorrect).length;
      const accuracyPct =
        attempt.totalQuestions > 0
          ? Number(((correctCount / attempt.totalQuestions) * 100).toFixed(2))
          : 0;
      const scorePct = attempt.maxScore > 0 ? (score / attempt.maxScore) * 100 : 0;
      const passed = scorePct >= attempt.quiz.passingScorePct;
      const durationSec = Math.max(
        1,
        Math.round((now.getTime() - attempt.startedAt.getTime()) / 1000),
      );

      const xpAwarded = calculateAttemptXp({
        correctCount,
        totalQuestions: attempt.totalQuestions,
        passed,
      });

      const updatedCount = await tx.attempt.updateMany({
        where: { id: attempt.id, status: 'IN_PROGRESS' },
        data: {
          status: targetStatus,
          score,
          correctCount,
          accuracyPct,
          passed,
          xpAwarded,
          submittedAt: now,
          durationSec,
        },
      });
      if (updatedCount.count === 0) return;

      const idempotencyKey = `attempt:${attempt.id}:completion`;
      const existingTx = await tx.xpTransaction.findUnique({ where: { idempotencyKey } });
      let totalAddedXp = 0;

      if (!existingTx) {
        await tx.xpTransaction.create({
          data: {
            userId: attempt.userId,
            sourceType: 'ATTEMPT_COMPLETION',
            sourceId: attempt.id,
            idempotencyKey,
            amount: xpAwarded,
            description: `Completed "${attempt.quiz.title}" (${correctCount}/${attempt.totalQuestions})`,
          },
        });
        totalAddedXp += xpAwarded;
      }

      // Update daily streak
      const todayStr = utcDayString(now);
      const yesterdayStr = utcDayString(new Date(now.getTime() - 24 * 60 * 60 * 1000));
      const streak = await tx.userStreak.findUnique({ where: { userId: attempt.userId } });

      let nextCurrentStreak = 1;
      let nextLongestStreak = 1;
      if (streak) {
        const lastStr = streak.lastActivityDate ? utcDayString(streak.lastActivityDate) : null;
        if (lastStr === todayStr) {
          nextCurrentStreak = Math.max(1, streak.currentStreak);
        } else if (lastStr === yesterdayStr) {
          nextCurrentStreak = streak.currentStreak + 1;
        } else {
          nextCurrentStreak = 1;
        }
        nextLongestStreak = Math.max(streak.longestStreak, nextCurrentStreak);
        await tx.userStreak.update({
          where: { userId: attempt.userId },
          data: {
            currentStreak: nextCurrentStreak,
            longestStreak: nextLongestStreak,
            lastActivityDate: now,
          },
        });
      } else {
        await tx.userStreak.create({
          data: {
            userId: attempt.userId,
            currentStreak: 1,
            longestStreak: 1,
            lastActivityDate: now,
          },
        });
      }

      // Evaluate achievement unlocks
      const completedCount = await tx.attempt.count({
        where: { userId: attempt.userId, status: { in: ['SUBMITTED', 'EXPIRED'] } },
      });
      const activeAchievements = await tx.achievement.findMany({ where: { isActive: true } });
      const unlockedIds = new Set(
        (
          await tx.userAchievement.findMany({
            where: { userId: attempt.userId },
            select: { achievementId: true },
          })
        ).map((u) => u.achievementId),
      );

      for (const ach of activeAchievements) {
        if (unlockedIds.has(ach.id)) continue;
        const criteria = ach.criteria as { type?: string; threshold?: number };
        let qualified = false;
        if (criteria.type === 'ATTEMPTS_COMPLETED') {
          qualified = completedCount >= (criteria.threshold ?? 1);
        } else if (criteria.type === 'ACCURACY_PCT') {
          qualified = accuracyPct >= (criteria.threshold ?? 100);
        } else if (criteria.type === 'STREAK_DAYS') {
          qualified = nextCurrentStreak >= (criteria.threshold ?? 3);
        }
        if (qualified) {
          await tx.userAchievement.create({
            data: { userId: attempt.userId, achievementId: ach.id },
          });
          const achKey = `achievement:${attempt.userId}:${ach.id}`;
          await tx.xpTransaction.create({
            data: {
              userId: attempt.userId,
              sourceType: 'ACHIEVEMENT_BONUS',
              sourceId: ach.id,
              idempotencyKey: achKey,
              amount: ach.xpReward,
              description: `Unlocked badge: ${ach.name}`,
            },
          });
          totalAddedXp += ach.xpReward;
          await tx.notification.create({
            data: {
              userId: attempt.userId,
              type: 'ACHIEVEMENT_UNLOCKED',
              title: `Badge Unlocked: ${ach.name}`,
              body: `You earned +${ach.xpReward} XP for unlocking ${ach.name}.`,
              actionUrl: '/achievements',
            },
          });
        }
      }

      if (totalAddedXp > 0) {
        const user = await tx.user.findUniqueOrThrow({
          where: { id: attempt.userId },
          select: { totalXp: true },
        });
        const newTotalXp = user.totalXp + totalAddedXp;
        await tx.user.update({
          where: { id: attempt.userId },
          data: {
            totalXp: newTotalXp,
            level: calculateLevel(newTotalXp),
          },
        });
      }
    });
  }

  async submitAttempt(userId: string, attemptId: string): Promise<AttemptReviewDto> {
    const attempt = await this.prisma.attempt.findUnique({ where: { id: attemptId } });
    if (!attempt) throw Errors.notFound('Attempt not found');
    if (attempt.userId !== userId) throw Errors.forbidden();

    if (attempt.status === 'IN_PROGRESS') {
      const targetStatus =
        attempt.expiresAt && Date.now() > attempt.expiresAt.getTime() + ATTEMPT_GRACE_MS
          ? 'EXPIRED'
          : 'SUBMITTED';
      await this.finalizeAttemptInternal(attemptId, targetStatus);
    }

    return this.getReview({ id: userId, role: 'STUDENT' }, attemptId);
  }

  async abandonAttempt(userId: string, attemptId: string): Promise<void> {
    const attempt = await this.prisma.attempt.findUnique({ where: { id: attemptId } });
    if (!attempt) throw Errors.notFound('Attempt not found');
    if (attempt.userId !== userId) throw Errors.forbidden();
    if (attempt.status !== 'IN_PROGRESS') {
      throw Errors.conflict('Only in-progress attempts can be discarded');
    }
    await this.prisma.attempt.update({
      where: { id: attemptId },
      data: { status: 'ABANDONED', submittedAt: new Date() },
    });
  }

  async getReview(
    principal: { id: string; role: string },
    attemptId: string,
  ): Promise<AttemptReviewDto> {
    const attempt = await this.prisma.attempt.findUnique({
      where: { id: attemptId },
      include: {
        quiz: {
          include: {
            category: { select: { name: true } },
            questions: {
              include: { options: { orderBy: { orderIndex: 'asc' } } },
            },
          },
        },
        answers: true,
      },
    });

    if (!attempt) throw Errors.notFound('Attempt not found');
    if (
      principal.role !== 'ADMIN' &&
      attempt.userId !== principal.id &&
      attempt.quiz.creatorId !== principal.id
    ) {
      throw Errors.forbidden();
    }

    if (attempt.status === 'IN_PROGRESS') {
      throw Errors.conflict('Submit the attempt before viewing answer review');
    }

    const answerByQ = new Map(attempt.answers.map((a) => [a.questionId, a]));
    const questionById = new Map(attempt.quiz.questions.map((q) => [q.id, q]));

    const items = attempt.questionOrder
      .map((qId) => questionById.get(qId))
      .filter((q): q is NonNullable<typeof q> => Boolean(q))
      .map((q) => {
        const ans = answerByQ.get(q.id);
        return {
          questionId: q.id,
          type: q.type,
          prompt: q.prompt,
          points: q.points,
          explanation: attempt.quiz.showExplanations ? q.explanation : null,
          selectedOptionIds: ans?.selectedOptionIds ?? [],
          correctOptionIds: q.options.filter((o) => o.isCorrect).map((o) => o.id),
          isCorrect: ans?.isCorrect ?? false,
          pointsAwarded: ans?.pointsAwarded ?? 0,
          options: q.options.map((o) => ({
            id: o.id,
            label: o.label,
            isCorrect: o.isCorrect,
          })),
        };
      });

    return {
      id: attempt.id,
      quizId: attempt.quizId,
      quizTitle: attempt.quiz.title,
      categoryName: attempt.quiz.category.name,
      status: attempt.status,
      score: attempt.score,
      maxScore: attempt.maxScore,
      correctCount: attempt.correctCount,
      totalQuestions: attempt.totalQuestions,
      accuracyPct: Number(attempt.accuracyPct),
      passed: attempt.passed,
      xpAwarded: attempt.xpAwarded,
      startedAt: attempt.startedAt.toISOString(),
      expiresAt: attempt.expiresAt ? attempt.expiresAt.toISOString() : null,
      submittedAt: attempt.submittedAt ? attempt.submittedAt.toISOString() : null,
      durationSec: attempt.durationSec,
      showExplanations: attempt.quiz.showExplanations,
      items,
    };
  }
}
