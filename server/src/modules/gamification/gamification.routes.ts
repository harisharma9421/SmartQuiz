import { Router, type RequestHandler } from 'express';
import type { PrismaClient } from '@prisma/client';
import {
  getLevelProgress,
  type GamificationSummaryDto,
  type LeaderboardRowDto,
  type XpTransactionDto,
} from '../../shared/index.js';
import { asyncHandler, sendSuccess } from '../../lib/http.js';

export interface GamificationStore {
  getSummary(userId: string): Promise<GamificationSummaryDto>;
  getXpHistory(userId: string, page: number, limit: number): Promise<{ items: XpTransactionDto[]; total: number }>;
  listAchievements(): Promise<
    Array<{ id: string; code: string; name: string; description: string; icon: string; xpReward: number }>
  >;
  getGlobalLeaderboard(limit: number): Promise<LeaderboardRowDto[]>;
  getWeeklyLeaderboard(limit: number): Promise<LeaderboardRowDto[]>;
}

export class PrismaGamificationStore implements GamificationStore {
  constructor(private readonly prisma: PrismaClient) {}

  async getSummary(userId: string): Promise<GamificationSummaryDto> {
    const [user, streak, achievements, unlocked] = await Promise.all([
      this.prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { totalXp: true } }),
      this.prisma.userStreak.findUnique({ where: { userId } }),
      this.prisma.achievement.findMany({ where: { isActive: true }, orderBy: { xpReward: 'asc' } }),
      this.prisma.userAchievement.findMany({ where: { userId } }),
    ]);

    const progress = getLevelProgress(user.totalXp);
    const unlockedMap = new Map(unlocked.map((u) => [u.achievementId, u.unlockedAt.toISOString()]));

    return {
      totalXp: user.totalXp,
      ...progress,
      streak: {
        currentStreak: streak?.currentStreak ?? 0,
        longestStreak: streak?.longestStreak ?? 0,
        lastActivityDate: streak?.lastActivityDate
          ? streak.lastActivityDate.toISOString().slice(0, 10)
          : null,
      },
      achievements: achievements.map((a) => ({
        id: a.id,
        code: a.code,
        name: a.name,
        description: a.description,
        icon: a.icon,
        xpReward: a.xpReward,
        unlocked: unlockedMap.has(a.id),
        unlockedAt: unlockedMap.get(a.id) ?? null,
      })),
    };
  }

  async getXpHistory(
    userId: string,
    page: number,
    limit: number,
  ): Promise<{ items: XpTransactionDto[]; total: number }> {
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.xpTransaction.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.xpTransaction.count({ where: { userId } }),
    ]);

    return {
      items: rows.map((r) => ({
        id: r.id,
        sourceType: r.sourceType,
        amount: r.amount,
        description: r.description,
        createdAt: r.createdAt.toISOString(),
      })),
      total,
    };
  }

  async listAchievements() {
    return this.prisma.achievement.findMany({
      where: { isActive: true },
      orderBy: { xpReward: 'asc' },
      select: { id: true, code: true, name: true, description: true, icon: true, xpReward: true },
    });
  }

  async getGlobalLeaderboard(limit: number): Promise<LeaderboardRowDto[]> {
    const users = await this.prisma.user.findMany({
      where: { status: 'ACTIVE' },
      orderBy: [{ totalXp: 'desc' }, { createdAt: 'asc' }],
      take: limit,
      select: { id: true, username: true, displayName: true, totalXp: true, level: true },
    });

    return users.map((u, idx) => ({
      rank: idx + 1,
      userId: u.id,
      username: u.username,
      displayName: u.displayName,
      totalXp: u.totalXp,
      level: u.level,
    }));
  }

  async getWeeklyLeaderboard(limit: number): Promise<LeaderboardRowDto[]> {
    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const grouped = await this.prisma.xpTransaction.groupBy({
      by: ['userId'],
      where: {
        createdAt: { gte: sevenDaysAgo },
        user: { status: 'ACTIVE' },
      },
      _sum: { amount: true },
      orderBy: { _sum: { amount: 'desc' } },
      take: limit,
    });

    if (grouped.length === 0) {
      return this.getGlobalLeaderboard(limit);
    }

    const users = await this.prisma.user.findMany({
      where: { id: { in: grouped.map((g) => g.userId) }, status: 'ACTIVE' },
      select: { id: true, username: true, displayName: true, level: true },
    });
    const userMap = new Map(users.map((u) => [u.id, u]));

    return grouped
      .map((g) => {
        const user = userMap.get(g.userId);
        if (!user) return null;
        return {
          userId: user.id,
          username: user.username,
          displayName: user.displayName,
          totalXp: g._sum.amount ?? 0,
          level: user.level,
        };
      })
      .filter((x): x is Omit<LeaderboardRowDto, 'rank'> => Boolean(x))
      .map((row, idx) => ({ ...row, rank: idx + 1 }));
  }
}

export function createGamificationRouters(store: GamificationStore, authenticate: RequestHandler) {
  const gamificationRouter = Router();
  const achievementsRouter = Router();
  const leaderboardsRouter = Router();

  gamificationRouter.use(authenticate);

  gamificationRouter.get(
    '/me',
    asyncHandler(async (req, res) => {
      const summary = await store.getSummary(req.user!.id);
      return sendSuccess(res, summary);
    }),
  );

  gamificationRouter.get(
    '/xp-history',
    asyncHandler(async (req, res) => {
      const page = Math.max(1, Number(req.query.page ?? 1) || 1);
      const limit = Math.min(50, Math.max(1, Number(req.query.limit ?? 20) || 20));
      const history = await store.getXpHistory(req.user!.id, page, limit);
      return sendSuccess(res, history.items, 200, {
        page,
        limit,
        total: history.total,
        totalPages: Math.max(1, Math.ceil(history.total / limit)),
      });
    }),
  );

  achievementsRouter.get(
    '/',
    asyncHandler(async (_req, res) => {
      const list = await store.listAchievements();
      return sendSuccess(res, list);
    }),
  );

  leaderboardsRouter.get(
    '/global',
    asyncHandler(async (req, res) => {
      const limit = Math.min(100, Math.max(1, Number(req.query.limit ?? 50) || 50));
      const rows = await store.getGlobalLeaderboard(limit);
      return sendSuccess(res, rows);
    }),
  );

  leaderboardsRouter.get(
    '/weekly',
    asyncHandler(async (req, res) => {
      const limit = Math.min(100, Math.max(1, Number(req.query.limit ?? 50) || 50));
      const rows = await store.getWeeklyLeaderboard(limit);
      return sendSuccess(res, rows);
    }),
  );

  return { gamificationRouter, achievementsRouter, leaderboardsRouter };
}
