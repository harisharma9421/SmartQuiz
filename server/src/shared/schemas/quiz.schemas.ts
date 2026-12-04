import { z } from 'zod';
import { Difficulties, QuestionTypes, QuizStatuses } from '../enums.js';

export const createCategorySchema = z.object({
  name: z.string().trim().min(2).max(80),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9-]+$/)
    .max(90)
    .optional(),
  description: z.string().trim().max(255).nullable().optional(),
  icon: z.string().trim().max(50).nullable().optional(),
  colorHex: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/, 'Color must be a 6-digit hex code')
    .nullable()
    .optional(),
});

export const updateCategorySchema = createCategorySchema.partial().extend({
  isActive: z.boolean().optional(),
});

export const createQuizSchema = z.object({
  title: z.string().trim().min(3, 'Quiz title must be at least 3 characters').max(160),
  categoryId: z.string().uuid('Valid categoryId is required'),
  description: z.string().trim().max(2000).nullable().optional(),
  coverImageUrl: z.string().url().max(500).nullable().optional(),
  difficulty: z.enum(Difficulties).default('MEDIUM'),
  isPublic: z.boolean().default(true),
  timeLimitSec: z.number().int().min(30).max(14400).nullable().optional(),
  defaultQuestionTimeSec: z.number().int().min(5).max(300).default(30),
  passingScorePct: z.number().int().min(0).max(100).default(60),
  maxAttempts: z.number().int().min(1).max(100).nullable().optional(),
  shuffleQuestions: z.boolean().default(false),
  shuffleOptions: z.boolean().default(false),
  showExplanations: z.boolean().default(true),
  tags: z.array(z.string().trim().min(1).max(30)).max(10).default([]),
});

export const updateQuizSchema = createQuizSchema.partial();

export const optionInputSchema = z.object({
  label: z.string().trim().min(1, 'Option text cannot be empty').max(500),
  isCorrect: z.boolean(),
});

const baseQuestionSchema = z.object({
  type: z.enum(QuestionTypes),
  prompt: z.string().trim().min(3, 'Question prompt must be at least 3 characters').max(2000),
  explanation: z.string().trim().max(2000).nullable().optional(),
  mediaUrl: z.string().url().max(500).nullable().optional(),
  points: z.number().int().min(10).max(10000).default(100),
  timeLimitSec: z.number().int().min(5).max(600).nullable().optional(),
  options: z.array(optionInputSchema).min(2, 'At least 2 options are required').max(8),
});

function validateQuestionOptions(
  data: { type: (typeof QuestionTypes)[number]; options: { isCorrect: boolean }[] },
  ctx: z.RefinementCtx,
) {
  const correctCount = data.options.filter((opt) => opt.isCorrect).length;
  if (data.type === 'TRUE_FALSE' && data.options.length !== 2) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['options'],
      message: 'TRUE_FALSE questions must have exactly 2 options',
    });
  }
  if ((data.type === 'MCQ' || data.type === 'TRUE_FALSE') && correctCount !== 1) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['options'],
      message: `${data.type} questions must have exactly 1 correct option`,
    });
  }
  if (data.type === 'MULTI_SELECT' && correctCount < 1) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['options'],
      message: 'MULTI_SELECT questions must have at least 1 correct option',
    });
  }
}

export const createQuestionSchema = baseQuestionSchema.superRefine(validateQuestionOptions);
export const updateQuestionSchema = baseQuestionSchema.superRefine(validateQuestionOptions);

export const reorderQuestionsSchema = z.object({
  orderedIds: z.array(z.string().uuid()).min(1),
});

export const createBankItemSchema = baseQuestionSchema
  .extend({
    categoryId: z.string().uuid(),
    difficulty: z.enum(Difficulties).default('MEDIUM'),
    tags: z.array(z.string().trim().min(1).max(30)).max(10).default([]),
  })
  .superRefine(validateQuestionOptions);

export const importBankQuestionsSchema = z.object({
  bankItemIds: z.array(z.string().uuid()).min(1).max(50),
});

export const bulkImportBankItemSchema = baseQuestionSchema
  .extend({
    categoryId: z.string().uuid().optional(),
    categorySlug: z.string().trim().min(1).max(90).optional(),
    difficulty: z.enum(Difficulties).default('MEDIUM'),
    tags: z.array(z.string().trim().min(1).max(30)).max(10).default([]),
  })
  .superRefine(validateQuestionOptions);

export const bulkImportBankSchema = z.object({
  defaultCategoryId: z.string().uuid().optional(),
  items: z
    .array(bulkImportBankItemSchema)
    .min(1, 'At least 1 question is required for bulk import')
    .max(100, 'Maximum 100 questions per import batch'),
});

export const quizListQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
  category: z.string().trim().max(90).optional(),
  difficulty: z.enum(Difficulties).optional(),
  status: z.enum(QuizStatuses).optional(),
  sort: z.enum(['newest', 'popular']).default('newest'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(12),
});

export type CreateQuizInput = z.infer<typeof createQuizSchema>;
export type UpdateQuizInput = z.infer<typeof updateQuizSchema>;
export type CreateQuestionInput = z.infer<typeof createQuestionSchema>;
export type CreateBankItemInput = z.infer<typeof createBankItemSchema>;
export type BulkImportBankInput = z.infer<typeof bulkImportBankSchema>;
export type QuizListQuery = z.infer<typeof quizListQuerySchema>;
