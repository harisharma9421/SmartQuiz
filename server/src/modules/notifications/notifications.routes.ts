import { Router, type RequestHandler } from 'express';
import type { PrismaClient } from '@prisma/client';
import type { NotificationDto } from '../../shared/index.js';
import { Errors } from '../../lib/errors.js';
import { asyncHandler, sendSuccess } from '../../lib/http.js';

export interface NotificationStore {
  listForUser(
    userId: string,
    unreadOnly: boolean,
  ): Promise<{ items: NotificationDto[]; unreadCount: number }>;
  markRead(userId: string, notificationId: string): Promise<boolean>;
  markAllRead(userId: string): Promise<void>;
}

export class PrismaNotificationStore implements NotificationStore {
  constructor(private readonly prisma: PrismaClient) {}

  async listForUser(
    userId: string,
    unreadOnly: boolean,
  ): Promise<{ items: NotificationDto[]; unreadCount: number }> {
    const [rows, unreadCount] = await Promise.all([
      this.prisma.notification.findMany({
        where: { userId, ...(unreadOnly ? { isRead: false } : {}) },
        orderBy: { createdAt: 'desc' },
        take: 30,
      }),
      this.prisma.notification.count({ where: { userId, isRead: false } }),
    ]);

    return {
      items: rows.map((r) => ({
        id: r.id,
        type: r.type,
        title: r.title,
        body: r.body,
        actionUrl: r.actionUrl,
        isRead: r.isRead,
        createdAt: r.createdAt.toISOString(),
      })),
      unreadCount,
    };
  }

  async markRead(userId: string, notificationId: string): Promise<boolean> {
    const res = await this.prisma.notification.updateMany({
      where: { id: notificationId, userId },
      data: { isRead: true, readAt: new Date() },
    });
    return res.count > 0;
  }

  async markAllRead(userId: string): Promise<void> {
    await this.prisma.notification.updateMany({
      where: { userId, isRead: false },
      data: { isRead: true, readAt: new Date() },
    });
  }
}

export function createNotificationsRouter(
  store: NotificationStore,
  authenticate: RequestHandler,
): Router {
  const router = Router();
  router.use(authenticate);

  router.get(
    '/',
    asyncHandler(async (req, res) => {
      const unreadOnly = req.query.unreadOnly === 'true';
      const result = await store.listForUser(req.user!.id, unreadOnly);
      return sendSuccess(res, result);
    }),
  );

  router.patch(
    '/:id/read',
    asyncHandler(async (req, res) => {
      const ok = await store.markRead(req.user!.id, String(req.params.id));
      if (!ok) throw Errors.notFound('Notification not found');
      return sendSuccess(res, { read: true });
    }),
  );

  router.post(
    '/read-all',
    asyncHandler(async (req, res) => {
      await store.markAllRead(req.user!.id);
      return sendSuccess(res, { readAll: true });
    }),
  );

  return router;
}
