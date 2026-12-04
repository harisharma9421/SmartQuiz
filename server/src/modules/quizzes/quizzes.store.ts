import crypto from 'node:crypto';
import type { Difficulty, PrismaClient, QuestionType, QuizStatus } from '@prisma/client';
import type {
  BulkImportBankInput,
  CreateBankItemInput,
  CreateQuestionInput,
  CreateQuizInput,
  EditorQuestionDto,
  QuestionBankItemDto,
  QuizListQuery,
  QuizSummaryDto,
  UpdateQuizInput,
} from '../../shared/index.js';
import { Errors } from '../../lib/errors.js';

export interface QuizStore {
  listPublicQuizzes(query: QuizListQuery): Promise<{ items: QuizSummaryDto[]; total: number }>;
  listInstructorQuizzes(
    creatorId: string,
    query: QuizListQuery,
  ): Promise<{ items: QuizSummaryDto[]; total: number }>;
  findQuizById(id: string): Promise<QuizSummaryDto | null>;
  createQuiz(creatorId: string, input: CreateQuizInput): Promise<QuizSummaryDto>;
  updateQuiz(quizId: string, input: UpdateQuizInput): Promise<QuizSummaryDto>;
  setQuizStatus(quizId: string, status: QuizStatus): Promise<QuizSummaryDto>;
  deleteQuiz(quizId: string): Promise<void>;
  quizHasAttemptsOrSessions(quizId: string): Promise<boolean>;

  listQuizQuestions(quizId: string): Promise<EditorQuestionDto[]>;
  findQuestionById(quizId: string, questionId: string): Promise<EditorQuestionDto | null>;
  createQuestion(quizId: string, input: CreateQuestionInput): Promise<EditorQuestionDto>;
  updateQuestion(
    quizId: string,
    questionId: string,
    input: CreateQuestionInput,
  ): Promise<EditorQuestionDto>;
  deleteQuestion(quizId: string, questionId: string): Promise<void>;
  reorderQuestions(quizId: string, orderedIds: string[]): Promise<EditorQuestionDto[]>;

  listBankItems(
    ownerId: string,
    filters: { q?: string; categoryId?: string; difficulty?: Difficulty; type?: QuestionType },
  ): Promise<QuestionBankItemDto[]>;
  createBankItem(ownerId: string, input: CreateBankItemInput): Promise<QuestionBankItemDto>;
  bulkImportBankItems(ownerId: string, input: BulkImportBankInput): Promise<QuestionBankItemDto[]>;
  updateBankItem(
    ownerId: string,
    itemId: string,
    input: CreateBankItemInput,
  ): Promise<QuestionBankItemDto | null>;
  deleteBankItem(ownerId: string, itemId: string): Promise<boolean>;
  importBankItemsToQuiz(
    quizId: string,
    ownerId: string,
    bankItemIds: string[],
  ): Promise<EditorQuestionDto[]>;
}

function slugifyTitle(title: string): string {
  const base = title
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120);
  const suffix = crypto.randomBytes(3).toString('hex');
  return `${base || 'quiz'}-${suffix}`;
}

const quizInclude = {
  category: { select: { id: true, name: true, slug: true, colorHex: true } },
  creator: { select: { id: true, username: true, displayName: true } },
  questions: { select: { points: true } },
  _count: { select: { attempts: true } },
} as const;

type PrismaQuizRow = {
  id: string;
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
  category: { id: string; name: string; slug: string; colorHex: string | null };
  creator: { id: string; username: string; displayName: string };
  questions: Array<{ points: number }>;
  _count: { attempts: number };
};

function mapQuizSummary(row: PrismaQuizRow): QuizSummaryDto {
  return {
    id: row.id,
    title: row.title,
    slug: row.slug,
    description: row.description,
    difficulty: row.difficulty,
    status: row.status,
    isPublic: row.isPublic,
    timeLimitSec: row.timeLimitSec,
    defaultQuestionTimeSec: row.defaultQuestionTimeSec,
    passingScorePct: row.passingScorePct,
    maxAttempts: row.maxAttempts,
    shuffleQuestions: row.shuffleQuestions,
    shuffleOptions: row.shuffleOptions,
    showExplanations: row.showExplanations,
    tags: row.tags,
    questionCount: row.questions.length,
    totalPoints: row.questions.reduce((acc, q) => acc + q.points, 0),
    attemptCount: row._count.attempts,
    category: row.category,
    creator: row.creator,
    publishedAt: row.publishedAt ? row.publishedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export class PrismaQuizStore implements QuizStore {
  constructor(private readonly prisma: PrismaClient) {}

  async listPublicQuizzes(query: QuizListQuery): Promise<{ items: QuizSummaryDto[]; total: number }> {
    const where = {
      status: 'PUBLISHED' as const,
      isPublic: true,
      ...(query.difficulty ? { difficulty: query.difficulty } : {}),
      ...(query.category ? { category: { slug: query.category } } : {}),
      ...(query.q
        ? {
            OR: [
              { title: { contains: query.q, mode: 'insensitive' as const } },
              { description: { contains: query.q, mode: 'insensitive' as const } },
            ],
          }
        : {}),
    };

    const [rows, total] = await this.prisma.$transaction([
      this.prisma.quiz.findMany({
        where,
        include: quizInclude,
        orderBy:
          query.sort === 'popular'
            ? { attempts: { _count: 'desc' } }
            : { publishedAt: 'desc' },
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      this.prisma.quiz.count({ where }),
    ]);

    return { items: rows.map(mapQuizSummary), total };
  }

  async listInstructorQuizzes(
    creatorId: string,
    query: QuizListQuery,
  ): Promise<{ items: QuizSummaryDto[]; total: number }> {
    const where = {
      creatorId,
      ...(query.status ? { status: query.status } : {}),
      ...(query.q
        ? { title: { contains: query.q, mode: 'insensitive' as const } }
        : {}),
    };

    const [rows, total] = await this.prisma.$transaction([
      this.prisma.quiz.findMany({
        where,
        include: quizInclude,
        orderBy: { updatedAt: 'desc' },
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      this.prisma.quiz.count({ where }),
    ]);

    return { items: rows.map(mapQuizSummary), total };
  }

  async findQuizById(id: string): Promise<QuizSummaryDto | null> {
    const row = await this.prisma.quiz.findUnique({ where: { id }, include: quizInclude });
    return row ? mapQuizSummary(row) : null;
  }

  async createQuiz(creatorId: string, input: CreateQuizInput): Promise<QuizSummaryDto> {
    const created = await this.prisma.quiz.create({
      data: {
        creatorId,
        categoryId: input.categoryId,
        title: input.title,
        slug: slugifyTitle(input.title),
        description: input.description ?? null,
        coverImageUrl: input.coverImageUrl ?? null,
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
      },
      include: quizInclude,
    });
    return mapQuizSummary(created);
  }

  async updateQuiz(quizId: string, input: UpdateQuizInput): Promise<QuizSummaryDto> {
    const updated = await this.prisma.quiz.update({
      where: { id: quizId },
      data: {
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.categoryId !== undefined ? { categoryId: input.categoryId } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.coverImageUrl !== undefined ? { coverImageUrl: input.coverImageUrl } : {}),
        ...(input.difficulty !== undefined ? { difficulty: input.difficulty } : {}),
        ...(input.isPublic !== undefined ? { isPublic: input.isPublic } : {}),
        ...(input.timeLimitSec !== undefined ? { timeLimitSec: input.timeLimitSec } : {}),
        ...(input.defaultQuestionTimeSec !== undefined
          ? { defaultQuestionTimeSec: input.defaultQuestionTimeSec }
          : {}),
        ...(input.passingScorePct !== undefined ? { passingScorePct: input.passingScorePct } : {}),
        ...(input.maxAttempts !== undefined ? { maxAttempts: input.maxAttempts } : {}),
        ...(input.shuffleQuestions !== undefined
          ? { shuffleQuestions: input.shuffleQuestions }
          : {}),
        ...(input.shuffleOptions !== undefined ? { shuffleOptions: input.shuffleOptions } : {}),
        ...(input.showExplanations !== undefined
          ? { showExplanations: input.showExplanations }
          : {}),
        ...(input.tags !== undefined ? { tags: input.tags } : {}),
      },
      include: quizInclude,
    });
    return mapQuizSummary(updated);
  }

  async setQuizStatus(quizId: string, status: QuizStatus): Promise<QuizSummaryDto> {
    const updated = await this.prisma.quiz.update({
      where: { id: quizId },
      data: {
        status,
        ...(status === 'PUBLISHED' ? { publishedAt: new Date() } : {}),
      },
      include: quizInclude,
    });
    return mapQuizSummary(updated);
  }

  async deleteQuiz(quizId: string): Promise<void> {
    await this.prisma.quiz.delete({ where: { id: quizId } });
  }

  async quizHasAttemptsOrSessions(quizId: string): Promise<boolean> {
    const [attempts, sessions] = await Promise.all([
      this.prisma.attempt.count({ where: { quizId } }),
      this.prisma.liveSession.count({ where: { quizId } }),
    ]);
    return attempts > 0 || sessions > 0;
  }

  async listQuizQuestions(quizId: string): Promise<EditorQuestionDto[]> {
    return this.prisma.question.findMany({
      where: { quizId },
      orderBy: { orderIndex: 'asc' },
      include: { options: { orderBy: { orderIndex: 'asc' } } },
    });
  }

  async findQuestionById(quizId: string, questionId: string): Promise<EditorQuestionDto | null> {
    return this.prisma.question.findFirst({
      where: { id: questionId, quizId },
      include: { options: { orderBy: { orderIndex: 'asc' } } },
    });
  }

  async createQuestion(quizId: string, input: CreateQuestionInput): Promise<EditorQuestionDto> {
    return this.prisma.$transaction(async (tx) => {
      const count = await tx.question.count({ where: { quizId } });
      return tx.question.create({
        data: {
          quizId,
          type: input.type,
          prompt: input.prompt,
          explanation: input.explanation ?? null,
          mediaUrl: input.mediaUrl ?? null,
          points: input.points,
          timeLimitSec: input.timeLimitSec ?? null,
          orderIndex: count,
          options: {
            create: input.options.map((opt, idx) => ({
              label: opt.label,
              isCorrect: opt.isCorrect,
              orderIndex: idx,
            })),
          },
        },
        include: { options: { orderBy: { orderIndex: 'asc' } } },
      });
    });
  }

  async updateQuestion(
    quizId: string,
    questionId: string,
    input: CreateQuestionInput,
  ): Promise<EditorQuestionDto> {
    return this.prisma.$transaction(async (tx) => {
      await tx.questionOption.deleteMany({ where: { questionId } });
      return tx.question.update({
        where: { id: questionId, quizId },
        data: {
          type: input.type,
          prompt: input.prompt,
          explanation: input.explanation ?? null,
          mediaUrl: input.mediaUrl ?? null,
          points: input.points,
          timeLimitSec: input.timeLimitSec ?? null,
          options: {
            create: input.options.map((opt, idx) => ({
              label: opt.label,
              isCorrect: opt.isCorrect,
              orderIndex: idx,
            })),
          },
        },
        include: { options: { orderBy: { orderIndex: 'asc' } } },
      });
    });
  }

  async deleteQuestion(quizId: string, questionId: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await tx.question.delete({ where: { id: questionId, quizId } });
      const remaining = await tx.question.findMany({
        where: { quizId },
        orderBy: { orderIndex: 'asc' },
        select: { id: true },
      });
      // Shift to negative offsets first to avoid unique (quizId, orderIndex) collision
      for (let i = 0; i < remaining.length; i++) {
        await tx.question.update({
          where: { id: remaining[i]!.id },
          data: { orderIndex: -(i + 1) },
        });
      }
      for (let i = 0; i < remaining.length; i++) {
        await tx.question.update({
          where: { id: remaining[i]!.id },
          data: { orderIndex: i },
        });
      }
    });
  }

  async reorderQuestions(quizId: string, orderedIds: string[]): Promise<EditorQuestionDto[]> {
    await this.prisma.$transaction(async (tx) => {
      for (let i = 0; i < orderedIds.length; i++) {
        await tx.question.update({
          where: { id: orderedIds[i]!, quizId },
          data: { orderIndex: -(i + 1) },
        });
      }
      for (let i = 0; i < orderedIds.length; i++) {
        await tx.question.update({
          where: { id: orderedIds[i]!, quizId },
          data: { orderIndex: i },
        });
      }
    });
    return this.listQuizQuestions(quizId);
  }

  async listBankItems(
    ownerId: string,
    filters: { q?: string; categoryId?: string; difficulty?: Difficulty; type?: QuestionType },
  ): Promise<QuestionBankItemDto[]> {
    const rows = await this.prisma.questionBankItem.findMany({
      where: {
        ownerId,
        ...(filters.categoryId ? { categoryId: filters.categoryId } : {}),
        ...(filters.difficulty ? { difficulty: filters.difficulty } : {}),
        ...(filters.type ? { type: filters.type } : {}),
        ...(filters.q ? { prompt: { contains: filters.q, mode: 'insensitive' } } : {}),
      },
      include: {
        category: { select: { name: true } },
        options: { orderBy: { orderIndex: 'asc' } },
      },
      orderBy: { updatedAt: 'desc' },
    });

    return rows.map((row) => ({
      id: row.id,
      ownerId: row.ownerId,
      categoryId: row.categoryId,
      categoryName: row.category.name,
      type: row.type,
      difficulty: row.difficulty,
      prompt: row.prompt,
      explanation: row.explanation,
      mediaUrl: row.mediaUrl,
      defaultPoints: row.defaultPoints,
      defaultTimeLimitSec: row.defaultTimeLimitSec,
      tags: row.tags,
      options: row.options.map((o) => ({
        id: o.id,
        label: o.label,
        isCorrect: o.isCorrect,
        orderIndex: o.orderIndex,
      })),
      createdAt: row.createdAt.toISOString(),
    }));
  }

  async createBankItem(ownerId: string, input: CreateBankItemInput): Promise<QuestionBankItemDto> {
    const row = await this.prisma.questionBankItem.create({
      data: {
        ownerId,
        categoryId: input.categoryId,
        type: input.type,
        difficulty: input.difficulty,
        prompt: input.prompt,
        explanation: input.explanation ?? null,
        mediaUrl: input.mediaUrl ?? null,
        defaultPoints: input.points,
        defaultTimeLimitSec: input.timeLimitSec ?? 30,
        tags: input.tags,
        options: {
          create: input.options.map((opt, idx) => ({
            label: opt.label,
            isCorrect: opt.isCorrect,
            orderIndex: idx,
          })),
        },
      },
      include: {
        category: { select: { name: true } },
        options: { orderBy: { orderIndex: 'asc' } },
      },
    });
    return {
      id: row.id,
      ownerId: row.ownerId,
      categoryId: row.categoryId,
      categoryName: row.category.name,
      type: row.type,
      difficulty: row.difficulty,
      prompt: row.prompt,
      explanation: row.explanation,
      mediaUrl: row.mediaUrl,
      defaultPoints: row.defaultPoints,
      defaultTimeLimitSec: row.defaultTimeLimitSec,
      tags: row.tags,
      options: row.options,
      createdAt: row.createdAt.toISOString(),
    };
  }

  async bulkImportBankItems(
    ownerId: string,
    input: BulkImportBankInput,
  ): Promise<QuestionBankItemDto[]> {
    const categories = await this.prisma.category.findMany({
      select: { id: true, slug: true },
    });
    const byId = new Set(categories.map((c) => c.id));
    const idBySlug = new Map(categories.map((c) => [c.slug, c.id]));

    const resolvedItems = input.items.map((item, idx) => {
      let resolvedCategoryId: string | undefined;
      if (item.categoryId && byId.has(item.categoryId)) {
        resolvedCategoryId = item.categoryId;
      } else if (item.categorySlug && idBySlug.has(item.categorySlug)) {
        resolvedCategoryId = idBySlug.get(item.categorySlug);
      } else if (input.defaultCategoryId && byId.has(input.defaultCategoryId)) {
        resolvedCategoryId = input.defaultCategoryId;
      }

      if (!resolvedCategoryId) {
        throw Errors.validation(
          `Item #${idx + 1} ("${item.prompt.slice(0, 35)}") is missing a valid categoryId or categorySlug`,
        );
      }
      return { item, resolvedCategoryId };
    });

    const createdRows = await this.prisma.$transaction(async (tx) => {
      const results = [];
      for (const { item, resolvedCategoryId } of resolvedItems) {
        const row = await tx.questionBankItem.create({
          data: {
            ownerId,
            categoryId: resolvedCategoryId,
            type: item.type,
            difficulty: item.difficulty,
            prompt: item.prompt,
            explanation: item.explanation ?? null,
            mediaUrl: item.mediaUrl ?? null,
            defaultPoints: item.points,
            defaultTimeLimitSec: item.timeLimitSec ?? 30,
            tags: item.tags,
            options: {
              create: item.options.map((opt, idx) => ({
                label: opt.label,
                isCorrect: opt.isCorrect,
                orderIndex: idx,
              })),
            },
          },
          include: {
            category: { select: { name: true } },
            options: { orderBy: { orderIndex: 'asc' } },
          },
        });
        results.push(row);
      }
      return results;
    });

    return createdRows.map((row) => ({
      id: row.id,
      ownerId: row.ownerId,
      categoryId: row.categoryId,
      categoryName: row.category.name,
      type: row.type,
      difficulty: row.difficulty,
      prompt: row.prompt,
      explanation: row.explanation,
      mediaUrl: row.mediaUrl,
      defaultPoints: row.defaultPoints,
      defaultTimeLimitSec: row.defaultTimeLimitSec,
      tags: row.tags,
      options: row.options,
      createdAt: row.createdAt.toISOString(),
    }));
  }

  async updateBankItem(
    ownerId: string,
    itemId: string,
    input: CreateBankItemInput,
  ): Promise<QuestionBankItemDto | null> {
    const existing = await this.prisma.questionBankItem.findFirst({
      where: { id: itemId, ownerId },
    });
    if (!existing) return null;

    const row = await this.prisma.$transaction(async (tx) => {
      await tx.questionBankOption.deleteMany({ where: { bankItemId: itemId } });
      return tx.questionBankItem.update({
        where: { id: itemId },
        data: {
          categoryId: input.categoryId,
          type: input.type,
          difficulty: input.difficulty,
          prompt: input.prompt,
          explanation: input.explanation ?? null,
          mediaUrl: input.mediaUrl ?? null,
          defaultPoints: input.points,
          defaultTimeLimitSec: input.timeLimitSec ?? 30,
          tags: input.tags,
          options: {
            create: input.options.map((opt, idx) => ({
              label: opt.label,
              isCorrect: opt.isCorrect,
              orderIndex: idx,
            })),
          },
        },
        include: {
          category: { select: { name: true } },
          options: { orderBy: { orderIndex: 'asc' } },
        },
      });
    });

    return {
      id: row.id,
      ownerId: row.ownerId,
      categoryId: row.categoryId,
      categoryName: row.category.name,
      type: row.type,
      difficulty: row.difficulty,
      prompt: row.prompt,
      explanation: row.explanation,
      mediaUrl: row.mediaUrl,
      defaultPoints: row.defaultPoints,
      defaultTimeLimitSec: row.defaultTimeLimitSec,
      tags: row.tags,
      options: row.options,
      createdAt: row.createdAt.toISOString(),
    };
  }

  async deleteBankItem(ownerId: string, itemId: string): Promise<boolean> {
    const res = await this.prisma.questionBankItem.deleteMany({
      where: { id: itemId, ownerId },
    });
    return res.count > 0;
  }

  async importBankItemsToQuiz(
    quizId: string,
    ownerId: string,
    bankItemIds: string[],
  ): Promise<EditorQuestionDto[]> {
    const items = await this.prisma.questionBankItem.findMany({
      where: { id: { in: bankItemIds }, ownerId },
      include: { options: { orderBy: { orderIndex: 'asc' } } },
    });

    await this.prisma.$transaction(async (tx) => {
      let idx = await tx.question.count({ where: { quizId } });
      for (const item of items) {
        await tx.question.create({
          data: {
            quizId,
            bankItemId: item.id,
            type: item.type,
            prompt: item.prompt,
            explanation: item.explanation,
            mediaUrl: item.mediaUrl,
            points: item.defaultPoints,
            timeLimitSec: item.defaultTimeLimitSec,
            orderIndex: idx++,
            options: {
              create: item.options.map((o, oIdx) => ({
                label: o.label,
                isCorrect: o.isCorrect,
                orderIndex: oIdx,
              })),
            },
          },
        });
      }
    });

    return this.listQuizQuestions(quizId);
  }
}
