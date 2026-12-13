import { Router, type RequestHandler } from 'express';
import type { PrismaClient, QuizStatus, ReportStatus, Role, UserStatus } from '@prisma/client';
import {
  adminModerateQuizSchema,
  adminUpdateUserRoleSchema,
  adminUpdateUserStatusSchema,
  createReportSchema,
  resolveReportSchema,
} from '../../shared/index.js';
import { Errors } from '../../lib/errors.js';
import { asyncHandler, sendSuccess } from '../../lib/http.js';
import { validateBody } from '../../middleware/validate.js';
import { requireRoles } from '../roles/roles.guards.js';

export interface AdminUserDto {
  id: string;
  email: string;
  username: string;
  displayName: string;
  role: Role;
  status: UserStatus;
  totalXp: number;
  level: number;
  createdAt: string;
}

export interface ContentReportDto {
  id: string;
  targetType: string;
  targetQuizId: string | null;
  targetQuizTitle: string | null;
  targetUserId: string | null;
  targetUsername: string | null;
  reason: string;
  details: string | null;
  status: ReportStatus;
  reporterUsername: string | null;
  resolutionNote: string | null;
  createdAt: string;
  resolvedAt: string | null;
}

export interface AuditLogDto {
  id: string;
  actorUsername: string | null;
  actorRole: Role | null;
  action: string;
  entityType: string;
  entityId: string | null;
  metadata: Record<string, unknown>;
  ipAddress: string | null;
  createdAt: string;
}

export interface AdminStore {
  createReport(
    reporterId: string,
    input: {
      targetType: 'QUIZ' | 'QUESTION' | 'USER';
      targetQuizId?: string;
      targetUserId?: string;
      reason: string;
      details?: string;
    },
  ): Promise<ContentReportDto>;
  listUsers(q?: string): Promise<AdminUserDto[]>;
  updateUserStatus(
    actorId: string,
    actorRole: Role,
    userId: string,
    status: UserStatus,
    reason: string,
    ipAddress?: string,
  ): Promise<AdminUserDto>;
  updateUserRole(
    actorId: string,
    actorRole: Role,
    userId: string,
    role: Role,
    reason: string,
    ipAddress?: string,
  ): Promise<AdminUserDto>;
  listQuizzes(status?: QuizStatus): Promise<
    Array<{ id: string; title: string; status: QuizStatus; creatorUsername: string; questionCount: number }>
  >;
  moderateQuiz(
    actorId: string,
    actorRole: Role,
    quizId: string,
    status: 'PUBLISHED' | 'ARCHIVED',
    reason: string,
    ipAddress?: string,
  ): Promise<{ id: string; status: QuizStatus }>;
  listReports(status?: ReportStatus): Promise<ContentReportDto[]>;
  resolveReport(
    actorId: string,
    actorRole: Role,
    reportId: string,
    status: 'UNDER_REVIEW' | 'RESOLVED' | 'DISMISSED',
    resolutionNote: string,
    ipAddress?: string,
  ): Promise<ContentReportDto>;
  listAuditLogs(limit: number): Promise<AuditLogDto[]>;
}

export class PrismaAdminStore implements AdminStore {
  constructor(private readonly prisma: PrismaClient) {}

  async createReport(
    reporterId: string,
    input: {
      targetType: 'QUIZ' | 'QUESTION' | 'USER';
      targetQuizId?: string;
      targetUserId?: string;
      reason: string;
      details?: string;
    },
  ): Promise<ContentReportDto> {
    const created = await this.prisma.contentReport.create({
      data: {
        reporterId,
        targetType: input.targetType,
        targetQuizId: input.targetQuizId ?? null,
        targetUserId: input.targetUserId ?? null,
        reason: input.reason,
        details: input.details ?? null,
      },
      include: {
        reporter: { select: { username: true } },
        targetQuiz: { select: { title: true } },
        targetUser: { select: { username: true } },
      },
    });
    return {
      id: created.id,
      targetType: created.targetType,
      targetQuizId: created.targetQuizId,
      targetQuizTitle: created.targetQuiz?.title ?? null,
      targetUserId: created.targetUserId,
      targetUsername: created.targetUser?.username ?? null,
      reason: created.reason,
      details: created.details,
      status: created.status,
      reporterUsername: created.reporter?.username ?? null,
      resolutionNote: created.resolutionNote,
      createdAt: created.createdAt.toISOString(),
      resolvedAt: created.resolvedAt ? created.resolvedAt.toISOString() : null,
    };
  }

  async listUsers(q?: string): Promise<AdminUserDto[]> {
    const rows = await this.prisma.user.findMany({
      where: q
        ? {
            OR: [
              { email: { contains: q, mode: 'insensitive' } },
              { username: { contains: q, mode: 'insensitive' } },
              { displayName: { contains: q, mode: 'insensitive' } },
            ],
          }
        : undefined,
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    return rows.map((u) => ({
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
  }

  async updateUserStatus(
    actorId: string,
    actorRole: Role,
    userId: string,
    status: UserStatus,
    reason: string,
    ipAddress?: string,
  ): Promise<AdminUserDto> {
    const now = new Date();
    const updated = await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.update({ where: { id: userId }, data: { status } });
      if (status === 'SUSPENDED') {
        await tx.refreshToken.updateMany({
          where: { userId, revokedAt: null },
          data: { revokedAt: now },
        });
      }
      await tx.auditLog.create({
        data: {
          actorId,
          actorRole,
          action: status === 'SUSPENDED' ? 'USER_SUSPENDED' : 'USER_ACTIVATED',
          entityType: 'User',
          entityId: userId,
          metadata: { reason, status },
          ipAddress: ipAddress ?? null,
        },
      });
      return user;
    });

    return {
      id: updated.id,
      email: updated.email,
      username: updated.username,
      displayName: updated.displayName,
      role: updated.role,
      status: updated.status,
      totalXp: updated.totalXp,
      level: updated.level,
      createdAt: updated.createdAt.toISOString(),
    };
  }

  async updateUserRole(
    actorId: string,
    actorRole: Role,
    userId: string,
    role: Role,
    reason: string,
    ipAddress?: string,
  ): Promise<AdminUserDto> {
    const updated = await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.update({ where: { id: userId }, data: { role } });
      await tx.auditLog.create({
        data: {
          actorId,
          actorRole,
          action: 'USER_ROLE_UPDATED',
          entityType: 'User',
          entityId: userId,
          metadata: { reason, role },
          ipAddress: ipAddress ?? null,
        },
      });
      return user;
    });

    return {
      id: updated.id,
      email: updated.email,
      username: updated.username,
      displayName: updated.displayName,
      role: updated.role,
      status: updated.status,
      totalXp: updated.totalXp,
      level: updated.level,
      createdAt: updated.createdAt.toISOString(),
    };
  }

  async listQuizzes(status?: QuizStatus) {
    const rows = await this.prisma.quiz.findMany({
      where: status ? { status } : undefined,
      include: {
        creator: { select: { username: true } },
        _count: { select: { questions: true } },
      },
      orderBy: { updatedAt: 'desc' },
      take: 50,
    });
    return rows.map((q) => ({
      id: q.id,
      title: q.title,
      status: q.status,
      creatorUsername: q.creator.username,
      questionCount: q._count.questions,
    }));
  }

  async moderateQuiz(
    actorId: string,
    actorRole: Role,
    quizId: string,
    status: 'PUBLISHED' | 'ARCHIVED',
    reason: string,
    ipAddress?: string,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.quiz.update({ where: { id: quizId }, data: { status } });
      await tx.auditLog.create({
        data: {
          actorId,
          actorRole,
          action: status === 'ARCHIVED' ? 'QUIZ_ARCHIVED' : 'QUIZ_RESTORED',
          entityType: 'Quiz',
          entityId: quizId,
          metadata: { reason, status },
          ipAddress: ipAddress ?? null,
        },
      });
      return { id: updated.id, status: updated.status };
    });
  }

  async listReports(status?: ReportStatus): Promise<ContentReportDto[]> {
    const rows = await this.prisma.contentReport.findMany({
      where: status ? { status } : undefined,
      include: {
        reporter: { select: { username: true } },
        targetQuiz: { select: { title: true } },
        targetUser: { select: { username: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    return rows.map((r) => ({
      id: r.id,
      targetType: r.targetType,
      targetQuizId: r.targetQuizId,
      targetQuizTitle: r.targetQuiz?.title ?? null,
      targetUserId: r.targetUserId,
      targetUsername: r.targetUser?.username ?? null,
      reason: r.reason,
      details: r.details,
      status: r.status,
      reporterUsername: r.reporter?.username ?? null,
      resolutionNote: r.resolutionNote,
      createdAt: r.createdAt.toISOString(),
      resolvedAt: r.resolvedAt ? r.resolvedAt.toISOString() : null,
    }));
  }

  async resolveReport(
    actorId: string,
    actorRole: Role,
    reportId: string,
    status: 'UNDER_REVIEW' | 'RESOLVED' | 'DISMISSED',
    resolutionNote: string,
    ipAddress?: string,
  ): Promise<ContentReportDto> {
    const now = new Date();
    const row = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.contentReport.update({
        where: { id: reportId },
        data: {
          status,
          resolutionNote,
          resolvedById: actorId,
          resolvedAt: status === 'RESOLVED' || status === 'DISMISSED' ? now : null,
        },
        include: {
          reporter: { select: { username: true } },
          targetQuiz: { select: { title: true } },
          targetUser: { select: { username: true } },
        },
      });
      await tx.auditLog.create({
        data: {
          actorId,
          actorRole,
          action: `REPORT_${status}`,
          entityType: 'ContentReport',
          entityId: reportId,
          metadata: { resolutionNote },
          ipAddress: ipAddress ?? null,
        },
      });
      if (updated.reporterId && (status === 'RESOLVED' || status === 'DISMISSED')) {
        await tx.notification.create({
          data: {
            userId: updated.reporterId,
            type: 'REPORT_RESOLVED',
            title: `Content Report ${status}`,
            body: resolutionNote,
          },
        });
      }
      return updated;
    });

    return {
      id: row.id,
      targetType: row.targetType,
      targetQuizId: row.targetQuizId,
      targetQuizTitle: row.targetQuiz?.title ?? null,
      targetUserId: row.targetUserId,
      targetUsername: row.targetUser?.username ?? null,
      reason: row.reason,
      details: row.details,
      status: row.status,
      reporterUsername: row.reporter?.username ?? null,
      resolutionNote: row.resolutionNote,
      createdAt: row.createdAt.toISOString(),
      resolvedAt: row.resolvedAt ? row.resolvedAt.toISOString() : null,
    };
  }

  async listAuditLogs(limit: number): Promise<AuditLogDto[]> {
    const rows = await this.prisma.auditLog.findMany({
      include: { actor: { select: { username: true } } },
      orderBy: { createdAt: 'desc' },
      take: limit,
    });
    return rows.map((r) => ({
      id: r.id,
      actorUsername: r.actor?.username ?? null,
      actorRole: r.actorRole,
      action: r.action,
      entityType: r.entityType,
      entityId: r.entityId,
      metadata: (r.metadata ?? {}) as Record<string, unknown>,
      ipAddress: r.ipAddress,
      createdAt: r.createdAt.toISOString(),
    }));
  }
}

export function createReportsRouter(store: AdminStore, authenticate: RequestHandler): Router {
  const router = Router();
  router.post(
    '/',
    authenticate,
    validateBody(createReportSchema),
    asyncHandler(async (req, res) => {
      const created = await store.createReport(req.user!.id, req.body);
      return sendSuccess(res, created, 201);
    }),
  );
  return router;
}

export function createAdminRouter(store: AdminStore, authenticate: RequestHandler): Router {
  const router = Router();
  router.use(authenticate, requireRoles('ADMIN', 'SUPER_ADMIN'));

  router.get(
    '/users',
    asyncHandler(async (req, res) => {
      const q = typeof req.query.q === 'string' ? req.query.q : undefined;
      return sendSuccess(res, await store.listUsers(q));
    }),
  );

  router.patch(
    '/users/:id/status',
    validateBody(adminUpdateUserStatusSchema),
    asyncHandler(async (req, res) => {
      const userId = String(req.params.id);
      if (userId === req.user!.id && req.body.status === 'SUSPENDED') {
        throw Errors.validation('You cannot suspend your own admin account');
      }
      const updated = await store.updateUserStatus(
        req.user!.id,
        req.user!.role,
        userId,
        req.body.status,
        req.body.reason,
        req.ip,
      );
      return sendSuccess(res, updated);
    }),
  );

  router.patch(
    '/users/:id/role',
    validateBody(adminUpdateUserRoleSchema),
    asyncHandler(async (req, res) => {
      const updated = await store.updateUserRole(
        req.user!.id,
        req.user!.role,
        String(req.params.id),
        req.body.role,
        req.body.reason,
        req.ip,
      );
      return sendSuccess(res, updated);
    }),
  );

  router.get(
    '/quizzes',
    asyncHandler(async (req, res) => {
      const status = typeof req.query.status === 'string' ? (req.query.status as QuizStatus) : undefined;
      return sendSuccess(res, await store.listQuizzes(status));
    }),
  );

  router.patch(
    '/quizzes/:id/status',
    validateBody(adminModerateQuizSchema),
    asyncHandler(async (req, res) => {
      const result = await store.moderateQuiz(
        req.user!.id,
        req.user!.role,
        String(req.params.id),
        req.body.status,
        req.body.reason,
        req.ip,
      );
      return sendSuccess(res, result);
    }),
  );

  router.get(
    '/reports',
    asyncHandler(async (req, res) => {
      const status =
        typeof req.query.status === 'string' ? (req.query.status as ReportStatus) : undefined;
      return sendSuccess(res, await store.listReports(status));
    }),
  );

  router.patch(
    '/reports/:id',
    validateBody(resolveReportSchema),
    asyncHandler(async (req, res) => {
      const result = await store.resolveReport(
        req.user!.id,
        req.user!.role,
        String(req.params.id),
        req.body.status,
        req.body.resolutionNote,
        req.ip,
      );
      return sendSuccess(res, result);
    }),
  );

  router.get(
    '/audit-logs',
    asyncHandler(async (req, res) => {
      const limit = Math.min(100, Math.max(1, Number(req.query.limit ?? 30) || 30));
      return sendSuccess(res, await store.listAuditLogs(limit));
    }),
  );

  return router;
}
