import { z } from 'zod';
import { ReportStatuses, ReportTargetTypes, Roles, UserStatuses } from '../enums.js';

export const createReportSchema = z
  .object({
    targetType: z.enum(ReportTargetTypes),
    targetQuizId: z.string().uuid().optional(),
    targetUserId: z.string().uuid().optional(),
    reason: z.string().trim().min(3).max(100),
    details: z.string().trim().max(1500).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.targetType === 'QUIZ' && !data.targetQuizId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['targetQuizId'],
        message: 'targetQuizId is required when reporting a quiz',
      });
    }
    if (data.targetType === 'USER' && !data.targetUserId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['targetUserId'],
        message: 'targetUserId is required when reporting a user',
      });
    }
  });

export const resolveReportSchema = z.object({
  status: z.enum(['UNDER_REVIEW', 'RESOLVED', 'DISMISSED'] as const),
  resolutionNote: z.string().trim().min(3).max(1000),
});

export const adminUpdateUserStatusSchema = z.object({
  status: z.enum(UserStatuses),
  reason: z.string().trim().min(3).max(500),
});

export const adminUpdateUserRoleSchema = z.object({
  role: z.enum(Roles),
  reason: z.string().trim().min(3).max(500),
});

export const adminModerateQuizSchema = z.object({
  status: z.enum(['PUBLISHED', 'ARCHIVED'] as const),
  reason: z.string().trim().min(3).max(500),
});

export const adminReportQuerySchema = z.object({
  status: z.enum(ReportStatuses).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
