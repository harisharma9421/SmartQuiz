import { Router, type RequestHandler } from 'express';
import { prisma } from '../../lib/prisma.js';
import { Errors } from '../../lib/errors.js';
import { asyncHandler, sendSuccess } from '../../lib/http.js';
import { requireRoles } from '../roles/roles.guards.js';

export function createSuperAdminRouter(authenticate: RequestHandler): Router {
  const router = Router();
  const guard = [authenticate, requireRoles('SUPER_ADMIN')];

  router.get(
    '/overview',
    ...guard,
    asyncHandler(async (_req, res) => {
      const [
        totalStudents,
        totalInstructors,
        pendingInstructors,
        approvedInstructors,
        rejectedInstructors,
        suspendedInstructors,
        totalPublishedQuizzes,
        activeLiveArenas,
      ] = await Promise.all([
        prisma.user.count({ where: { role: 'STUDENT' } }),
        prisma.user.count({ where: { role: 'INSTRUCTOR' } }),
        prisma.user.count({ where: { role: 'INSTRUCTOR', status: 'PENDING' } }),
        prisma.user.count({ where: { role: 'INSTRUCTOR', status: 'APPROVED' } }),
        prisma.user.count({ where: { role: 'INSTRUCTOR', status: 'REJECTED' } }),
        prisma.user.count({ where: { role: 'INSTRUCTOR', status: 'SUSPENDED' } }),
        prisma.quiz.count({ where: { status: 'PUBLISHED' } }),
        prisma.liveSession.count({ where: { status: { in: ['LOBBY', 'IN_PROGRESS'] } } }),
      ]);

      return sendSuccess(res, {
        totalStudents,
        totalInstructors,
        pendingInstructors,
        approvedInstructors,
        rejectedInstructors,
        suspendedInstructors,
        totalPublishedQuizzes,
        activeLiveArenas,
      });
    }),
  );

  router.get(
    '/instructors',
    ...guard,
    asyncHandler(async (_req, res) => {
      const instructors = await prisma.user.findMany({
        where: { role: 'INSTRUCTOR' },
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          displayName: true,
          email: true,
          username: true,
          status: true,
          statusReason: true,
          approvedAt: true,
          rejectedAt: true,
          createdAt: true,
        },
      });
      return sendSuccess(res, instructors);
    }),
  );

  router.post(
    '/instructors/:id/approve',
    ...guard,
    asyncHandler(async (req, res) => {
      const target = await prisma.user.findUnique({ where: { id: req.params.id } });
      if (!target || target.role !== 'INSTRUCTOR') throw Errors.notFound('Instructor not found');

      const updated = await prisma.user.update({
        where: { id: target.id },
        data: {
          status: 'APPROVED',
          approvedById: req.user!.id,
          approvedAt: new Date(),
          statusReason: null,
        },
        select: { id: true, displayName: true, email: true, status: true, approvedAt: true },
      });

      await prisma.auditLog.create({
        data: {
          actorId: req.user!.id,
          action: 'INSTRUCTOR_APPROVED',
          entityType: 'USER',
          entityId: target.id,
          metadata: { email: target.email },
        },
      });

      return sendSuccess(res, updated);
    }),
  );

  router.post(
    '/instructors/:id/reject',
    ...guard,
    asyncHandler(async (req, res) => {
      const target = await prisma.user.findUnique({ where: { id: req.params.id } });
      if (!target || target.role !== 'INSTRUCTOR') throw Errors.notFound('Instructor not found');
      const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim().slice(0, 500) : null;

      const updated = await prisma.user.update({
        where: { id: target.id },
        data: {
          status: 'REJECTED',
          rejectedAt: new Date(),
          statusReason: reason,
        },
        select: { id: true, displayName: true, email: true, status: true, rejectedAt: true, statusReason: true },
      });

      await prisma.auditLog.create({
        data: {
          actorId: req.user!.id,
          action: 'INSTRUCTOR_REJECTED',
          entityType: 'USER',
          entityId: target.id,
          metadata: { email: target.email, reason },
        },
      });

      return sendSuccess(res, updated);
    }),
  );

  router.post(
    '/instructors/:id/suspend',
    ...guard,
    asyncHandler(async (req, res) => {
      const target = await prisma.user.findUnique({ where: { id: req.params.id } });
      if (!target || target.role !== 'INSTRUCTOR') throw Errors.notFound('Instructor not found');
      const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim().slice(0, 500) : null;

      const updated = await prisma.user.update({
        where: { id: target.id },
        data: { status: 'SUSPENDED', statusReason: reason },
        select: { id: true, displayName: true, email: true, status: true, statusReason: true },
      });

      await prisma.refreshToken.updateMany({
        where: { userId: target.id, revokedAt: null },
        data: { revokedAt: new Date() },
      });

      await prisma.auditLog.create({
        data: {
          actorId: req.user!.id,
          action: 'INSTRUCTOR_SUSPENDED',
          entityType: 'USER',
          entityId: target.id,
          metadata: { email: target.email, reason },
        },
      });

      return sendSuccess(res, updated);
    }),
  );

  router.post(
    '/instructors/:id/reactivate',
    ...guard,
    asyncHandler(async (req, res) => {
      const target = await prisma.user.findUnique({ where: { id: req.params.id } });
      if (!target || target.role !== 'INSTRUCTOR') throw Errors.notFound('Instructor not found');

      const updated = await prisma.user.update({
        where: { id: target.id },
        data: { status: 'APPROVED', statusReason: null },
        select: { id: true, displayName: true, email: true, status: true },
      });

      await prisma.auditLog.create({
        data: {
          actorId: req.user!.id,
          action: 'INSTRUCTOR_REACTIVATED',
          entityType: 'USER',
          entityId: target.id,
          metadata: { email: target.email },
        },
      });

      return sendSuccess(res, updated);
    }),
  );

  router.get(
    '/audit-logs',
    ...guard,
    asyncHandler(async (_req, res) => {
      const logs = await prisma.auditLog.findMany({
        orderBy: { createdAt: 'desc' },
        take: 100,
      });
      return sendSuccess(res, logs);
    }),
  );

  return router;
}
