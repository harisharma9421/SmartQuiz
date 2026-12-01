import crypto from 'node:crypto';
import type { LiveSessionStatus, PrismaClient, QuestionType } from '@prisma/client';
import { calculateLevel } from '../../shared/index.js';

export interface LiveQuestionRecord {
  id: string;
  type: QuestionType;
  prompt: string;
  mediaUrl: string | null;
  explanation: string | null;
  points: number;
  timeLimitSec: number;
  options: Array<{ id: string; label: string; isCorrect: boolean }>;
}

export interface LiveSessionInitRecord {
  id: string;
  pinCode: string;
  quizId: string;
  quizTitle: string;
  hostId: string;
  maxParticipants: number;
  status: LiveSessionStatus;
  questions: LiveQuestionRecord[];
}

export interface SessionSummaryDto {
  id: string;
  pinCode: string;
  quizId: string;
  quizTitle: string;
  status: LiveSessionStatus;
  participantCount: number;
  createdAt: string;
  endedAt: string | null;
}

export interface SessionStore {
  createSession(
    hostId: string,
    quizId: string,
    maxParticipants: number,
  ): Promise<LiveSessionInitRecord>;
  findSessionByPin(pin: string): Promise<LiveSessionInitRecord | null>;
  findSessionById(id: string): Promise<SessionSummaryDto | null>;
  listMySessions(hostId: string): Promise<SessionSummaryDto[]>;
  listActivePublicSessions(): Promise<SessionSummaryDto[]>;
  persistSessionResults(params: {
    sessionId: string;
    status: 'COMPLETED' | 'CANCELLED';
    participants: Array<{
      id: string;
      userId: string | null;
      nickname: string;
      score: number;
      correctCount: number;
      maxStreak: number;
      rank: number;
    }>;
    answers: Array<{
      participantId: string;
      questionId: string;
      selectedOptionIds: string[];
      isCorrect: boolean;
      pointsAwarded: number;
      responseTimeMs: number;
    }>;
  }): Promise<void>;
}

function generateSixDigitPin(): string {
  return String(crypto.randomInt(100000, 1000000));
}

export class PrismaSessionStore implements SessionStore {
  constructor(private readonly prisma: PrismaClient) {}

  async createSession(
    hostId: string,
    quizId: string,
    maxParticipants: number,
  ): Promise<LiveSessionInitRecord> {
    const quiz = await this.prisma.quiz.findUniqueOrThrow({
      where: { id: quizId },
      include: {
        questions: {
          orderBy: { orderIndex: 'asc' },
          include: { options: { orderBy: { orderIndex: 'asc' } } },
        },
      },
    });

    let pinCode = generateSixDigitPin();
    for (let attempt = 0; attempt < 10; attempt++) {
      const collision = await this.prisma.liveSession.findFirst({
        where: { pinCode, status: { in: ['LOBBY', 'IN_PROGRESS', 'PAUSED'] } },
      });
      if (!collision) break;
      pinCode = generateSixDigitPin();
    }

    const session = await this.prisma.liveSession.create({
      data: {
        quizId: quiz.id,
        hostId,
        pinCode,
        maxParticipants,
        status: 'LOBBY',
      },
    });

    return {
      id: session.id,
      pinCode: session.pinCode,
      quizId: quiz.id,
      quizTitle: quiz.title,
      hostId,
      maxParticipants,
      status: session.status,
      questions: quiz.questions.map((q) => ({
        id: q.id,
        type: q.type,
        prompt: q.prompt,
        mediaUrl: q.mediaUrl,
        explanation: q.explanation,
        points: q.points,
        timeLimitSec: q.timeLimitSec ?? quiz.defaultQuestionTimeSec,
        options: q.options.map((o) => ({ id: o.id, label: o.label, isCorrect: o.isCorrect })),
      })),
    };
  }

  async findSessionByPin(pin: string): Promise<LiveSessionInitRecord | null> {
    const session = await this.prisma.liveSession.findFirst({
      where: { pinCode: pin, status: { in: ['LOBBY', 'IN_PROGRESS', 'PAUSED'] } },
      include: {
        quiz: {
          include: {
            questions: {
              orderBy: { orderIndex: 'asc' },
              include: { options: { orderBy: { orderIndex: 'asc' } } },
            },
          },
        },
      },
    });
    if (!session) return null;

    return {
      id: session.id,
      pinCode: session.pinCode,
      quizId: session.quizId,
      quizTitle: session.quiz.title,
      hostId: session.hostId,
      maxParticipants: session.maxParticipants,
      status: session.status,
      questions: session.quiz.questions.map((q) => ({
        id: q.id,
        type: q.type,
        prompt: q.prompt,
        mediaUrl: q.mediaUrl,
        explanation: q.explanation,
        points: q.points,
        timeLimitSec: q.timeLimitSec ?? session.quiz.defaultQuestionTimeSec,
        options: q.options.map((o) => ({ id: o.id, label: o.label, isCorrect: o.isCorrect })),
      })),
    };
  }

  async findSessionById(id: string): Promise<SessionSummaryDto | null> {
    const row = await this.prisma.liveSession.findUnique({
      where: { id },
      include: {
        quiz: { select: { title: true } },
        _count: { select: { participants: true } },
      },
    });
    if (!row) return null;
    return {
      id: row.id,
      pinCode: row.pinCode,
      quizId: row.quizId,
      quizTitle: row.quiz.title,
      status: row.status,
      participantCount: row._count.participants,
      createdAt: row.createdAt.toISOString(),
      endedAt: row.endedAt ? row.endedAt.toISOString() : null,
    };
  }

  async listMySessions(hostId: string): Promise<SessionSummaryDto[]> {
    const rows = await this.prisma.liveSession.findMany({
      where: { hostId },
      include: {
        quiz: { select: { title: true } },
        _count: { select: { participants: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 30,
    });
    return rows.map((r) => ({
      id: r.id,
      pinCode: r.pinCode,
      quizId: r.quizId,
      quizTitle: r.quiz.title,
      status: r.status,
      participantCount: r._count.participants,
      createdAt: r.createdAt.toISOString(),
      endedAt: r.endedAt ? r.endedAt.toISOString() : null,
    }));
  }

  async listActivePublicSessions(): Promise<SessionSummaryDto[]> {
    const rows = await this.prisma.liveSession.findMany({
      where: { status: { in: ['LOBBY', 'IN_PROGRESS'] }, quiz: { isPublic: true } },
      include: {
        quiz: { select: { title: true } },
        _count: { select: { participants: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 10,
    });
    return rows.map((r) => ({
      id: r.id,
      pinCode: r.pinCode,
      quizId: r.quizId,
      quizTitle: r.quiz.title,
      status: r.status,
      participantCount: r._count.participants,
      createdAt: r.createdAt.toISOString(),
      endedAt: null,
    }));
  }

  async persistSessionResults(params: {
    sessionId: string;
    status: 'COMPLETED' | 'CANCELLED';
    participants: Array<{
      id: string;
      userId: string | null;
      nickname: string;
      score: number;
      correctCount: number;
      maxStreak: number;
      rank: number;
    }>;
    answers: Array<{
      participantId: string;
      questionId: string;
      selectedOptionIds: string[];
      isCorrect: boolean;
      pointsAwarded: number;
      responseTimeMs: number;
    }>;
  }): Promise<void> {
    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      await tx.liveSession.update({
        where: { id: params.sessionId },
        data: { status: params.status, endedAt: now },
      });

      for (const p of params.participants) {
        await tx.sessionParticipant.upsert({
          where: { id: p.id },
          update: {
            score: p.score,
            correctCount: p.correctCount,
            maxStreak: p.maxStreak,
            rank: p.rank,
            isConnected: false,
          },
          create: {
            id: p.id,
            sessionId: params.sessionId,
            userId: p.userId,
            nickname: p.nickname,
            score: p.score,
            correctCount: p.correctCount,
            maxStreak: p.maxStreak,
            rank: p.rank,
            isConnected: false,
          },
        });

        if (p.userId && params.status === 'COMPLETED') {
          const xpEarned = Math.max(20, Math.round(p.score / 25));
          const key = `session:${params.sessionId}:participant:${p.id}:reward`;
          const exists = await tx.xpTransaction.findUnique({ where: { idempotencyKey: key } });
          if (!exists) {
            await tx.xpTransaction.create({
              data: {
                userId: p.userId,
                sourceType: 'LIVE_SESSION',
                sourceId: params.sessionId,
                idempotencyKey: key,
                amount: xpEarned,
                description: `Live arena rank #${p.rank} (${p.score} pts)`,
              },
            });
            const u = await tx.user.findUnique({
              where: { id: p.userId },
              select: { totalXp: true },
            });
            if (u) {
              const newXp = u.totalXp + xpEarned;
              await tx.user.update({
                where: { id: p.userId },
                data: { totalXp: newXp, level: calculateLevel(newXp) },
              });
            }
          }
        }
      }

      if (params.answers.length > 0) {
        await tx.sessionAnswer.createMany({
          data: params.answers.map((a) => ({
            sessionId: params.sessionId,
            participantId: a.participantId,
            questionId: a.questionId,
            selectedOptionIds: a.selectedOptionIds,
            isCorrect: a.isCorrect,
            pointsAwarded: a.pointsAwarded,
            responseTimeMs: a.responseTimeMs,
          })),
          skipDuplicates: true,
        });
      }
    });
  }
}
