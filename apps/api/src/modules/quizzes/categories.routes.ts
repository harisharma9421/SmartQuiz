import { Router, type RequestHandler } from 'express';
import type { PrismaClient } from '@prisma/client';
import { createCategorySchema } from '@quizpulse/shared';
import { asyncHandler, sendSuccess } from '../../lib/http.js';
import { validateBody } from '../../middleware/validate.js';
import { requireRoles } from '../roles/roles.guards.js';

export interface CategoryRecord {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  icon: string | null;
  colorHex: string | null;
  isActive: boolean;
}

export interface CategoryRepository {
  list(includeInactive: boolean): Promise<CategoryRecord[]>;
  create(input: {
    name: string;
    slug: string;
    description?: string | null;
    icon?: string | null;
    colorHex?: string | null;
  }): Promise<CategoryRecord>;
}

export class PrismaCategoryRepository implements CategoryRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async list(includeInactive: boolean): Promise<CategoryRecord[]> {
    return this.prisma.category.findMany({
      where: includeInactive ? undefined : { isActive: true },
      orderBy: { name: 'asc' },
    });
  }

  async create(input: {
    name: string;
    slug: string;
    description?: string | null;
    icon?: string | null;
    colorHex?: string | null;
  }): Promise<CategoryRecord> {
    return this.prisma.category.create({ data: input });
  }
}

function toSlug(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function createCategoryRouters(
  repo: CategoryRepository,
  authenticate: RequestHandler,
) {
  const publicRouter = Router();
  const adminRouter = Router();

  publicRouter.get(
    '/',
    asyncHandler(async (req, res) => {
      const includeInactive = req.query.includeInactive === 'true';
      const categories = await repo.list(includeInactive);
      return sendSuccess(res, categories);
    }),
  );

  adminRouter.post(
    '/',
    authenticate,
    requireRoles('ADMIN'),
    validateBody(createCategorySchema),
    asyncHandler(async (req, res) => {
      const created = await repo.create({
        name: req.body.name,
        slug: req.body.slug ?? toSlug(req.body.name),
        description: req.body.description ?? null,
        icon: req.body.icon ?? null,
        colorHex: req.body.colorHex ?? null,
      });
      return sendSuccess(res, created, 201);
    }),
  );

  return { publicRouter, adminRouter };
}
