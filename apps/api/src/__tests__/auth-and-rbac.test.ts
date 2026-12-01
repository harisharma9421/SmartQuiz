import crypto from 'node:crypto';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Role } from '@prisma/client';
import { createApp } from '../app.js';
import type {
  AuthRepository,
  PasswordResetRecord,
  RefreshTokenRecord,
  UserRecord,
} from '../modules/auth/auth.repository.js';
import type { CategoryRecord, CategoryRepository } from '../modules/quizzes/categories.routes.js';

class InMemoryAuthRepository implements AuthRepository {
  users = new Map<string, UserRecord>();
  refreshTokens = new Map<string, RefreshTokenRecord>();
  resetTokens = new Map<string, PasswordResetRecord>();
  auditLogs: Array<{ action: string; actorId: string | null }> = [];

  async findUserByEmailOrUsername(emailOrUsername: string): Promise<UserRecord | null> {
    const q = emailOrUsername.trim().toLowerCase();
    for (const u of this.users.values()) {
      if (u.email === q || u.username === q) return u;
    }
    return null;
  }

  async findUserById(id: string): Promise<UserRecord | null> {
    return this.users.get(id) ?? null;
  }

  async findUserByUsername(username: string): Promise<UserRecord | null> {
    const q = username.trim().toLowerCase();
    for (const u of this.users.values()) {
      if (u.username === q) return u;
    }
    return null;
  }

  async findUserStatusById(id: string): Promise<'ACTIVE' | 'SUSPENDED' | null> {
    return this.users.get(id)?.status ?? null;
  }

  async createUser(input: {
    email: string;
    username: string;
    displayName: string;
    passwordHash: string;
    role: 'STUDENT' | 'INSTRUCTOR';
  }): Promise<UserRecord> {
    const user: UserRecord = {
      id: crypto.randomUUID(),
      email: input.email,
      username: input.username,
      displayName: input.displayName,
      passwordHash: input.passwordHash,
      role: input.role,
      status: 'ACTIVE',
      avatarUrl: null,
      bio: null,
      preferences: {},
      totalXp: 0,
      level: 1,
      createdAt: new Date(),
    };
    this.users.set(user.id, user);
    return user;
  }

  async updateLastLogin(): Promise<void> {}

  async updateProfile(
    userId: string,
    input: {
      displayName?: string;
      bio?: string | null;
      avatarUrl?: string | null;
      preferences?: Record<string, unknown>;
    },
  ): Promise<UserRecord> {
    const u = this.users.get(userId)!;
    const updated: UserRecord = {
      ...u,
      ...(input.displayName !== undefined ? { displayName: input.displayName } : {}),
      ...(input.bio !== undefined ? { bio: input.bio } : {}),
      ...(input.avatarUrl !== undefined ? { avatarUrl: input.avatarUrl } : {}),
      ...(input.preferences !== undefined ? { preferences: input.preferences } : {}),
    };
    this.users.set(userId, updated);
    return updated;
  }

  async updatePasswordAndRevokeTokens(userId: string, passwordHash: string): Promise<void> {
    const u = this.users.get(userId)!;
    this.users.set(userId, { ...u, passwordHash });
    const now = new Date();
    for (const t of this.refreshTokens.values()) {
      if (t.userId === userId && !t.revokedAt) t.revokedAt = now;
    }
  }

  async createRefreshToken(input: {
    userId: string;
    tokenHash: string;
    familyId: string;
    expiresAt: Date;
  }): Promise<RefreshTokenRecord> {
    const rec: RefreshTokenRecord = {
      id: crypto.randomUUID(),
      userId: input.userId,
      tokenHash: input.tokenHash,
      familyId: input.familyId,
      expiresAt: input.expiresAt,
      revokedAt: null,
      replacedById: null,
    };
    this.refreshTokens.set(rec.id, rec);
    return rec;
  }

  async findRefreshTokenByHash(tokenHash: string): Promise<RefreshTokenRecord | null> {
    for (const t of this.refreshTokens.values()) {
      if (t.tokenHash === tokenHash) return t;
    }
    return null;
  }

  async rotateRefreshToken(params: {
    oldTokenId: string;
    newToken: { userId: string; tokenHash: string; familyId: string; expiresAt: Date };
    revokedAt: Date;
  }): Promise<RefreshTokenRecord> {
    const created = await this.createRefreshToken(params.newToken);
    const old = this.refreshTokens.get(params.oldTokenId)!;
    old.revokedAt = params.revokedAt;
    old.replacedById = created.id;
    return created;
  }

  async revokeRefreshTokenFamily(familyId: string, revokedAt: Date): Promise<void> {
    for (const t of this.refreshTokens.values()) {
      if (t.familyId === familyId && !t.revokedAt) t.revokedAt = revokedAt;
    }
  }

  async createPasswordResetToken(input: {
    userId: string;
    tokenHash: string;
    expiresAt: Date;
  }): Promise<void> {
    const rec: PasswordResetRecord = {
      id: crypto.randomUUID(),
      userId: input.userId,
      tokenHash: input.tokenHash,
      expiresAt: input.expiresAt,
      usedAt: null,
    };
    this.resetTokens.set(rec.id, rec);
  }

  async findPasswordResetByHash(tokenHash: string): Promise<PasswordResetRecord | null> {
    for (const r of this.resetTokens.values()) {
      if (r.tokenHash === tokenHash) return r;
    }
    return null;
  }

  async consumePasswordResetAndUpdatePassword(params: {
    resetTokenId: string;
    userId: string;
    passwordHash: string;
    usedAt: Date;
  }): Promise<void> {
    const r = this.resetTokens.get(params.resetTokenId)!;
    r.usedAt = params.usedAt;
    await this.updatePasswordAndRevokeTokens(params.userId, params.passwordHash);
  }

  async writeAuditLog(input: { actorId: string | null; actorRole: Role | null; action: string }) {
    this.auditLogs.push({ action: input.action, actorId: input.actorId });
  }
}

class InMemoryCategoryRepository implements CategoryRepository {
  items: CategoryRecord[] = [
    {
      id: crypto.randomUUID(),
      name: 'Computer Science',
      slug: 'computer-science',
      description: 'Systems and CS',
      icon: 'Cpu',
      colorHex: '#6366F1',
      isActive: true,
    },
  ];

  async list(includeInactive: boolean): Promise<CategoryRecord[]> {
    return includeInactive ? this.items : this.items.filter((i) => i.isActive);
  }

  async create(input: {
    name: string;
    slug: string;
    description?: string | null;
    icon?: string | null;
    colorHex?: string | null;
  }): Promise<CategoryRecord> {
    const rec: CategoryRecord = {
      id: crypto.randomUUID(),
      name: input.name,
      slug: input.slug,
      description: input.description ?? null,
      icon: input.icon ?? null,
      colorHex: input.colorHex ?? null,
      isActive: true,
    };
    this.items.push(rec);
    return rec;
  }
}

describe('QuizPulse API Foundation, Auth Rotation & RBAC', () => {
  let authRepo: InMemoryAuthRepository;
  let categoryRepo: InMemoryCategoryRepository;
  let pgUp = true;
  let redisUp = false;

  const makeApp = () =>
    createApp({
      authRepo,
      categoryRepo,
      checkPostgres: async () => pgUp,
      checkRedis: async () => redisUp,
      disableRateLimit: true,
    });

  beforeEach(() => {
    authRepo = new InMemoryAuthRepository();
    categoryRepo = new InMemoryCategoryRepository();
    pgUp = true;
    redisUp = false;
  });

  it('reports 503 degraded when Redis is down and 200 ok when both Postgres and Redis are up', async () => {
    const degraded = await request(makeApp()).get('/api/v1/health');
    expect(degraded.status).toBe(503);
    expect(degraded.body.data.dependencies).toEqual({ postgres: 'up', redis: 'down' });

    redisUp = true;
    const healthy = await request(makeApp()).get('/api/v1/health');
    expect(healthy.status).toBe(200);
    expect(healthy.body.data.status).toBe('ok');
  });

  it('registers a student, enforces unique email, and rejects ADMIN self-registration', async () => {
    const app = makeApp();
    const res = await request(app).post('/api/v1/auth/register').send({
      email: 'alice@quizpulse.dev',
      username: 'alice_1',
      displayName: 'Alice',
      password: 'Password123',
      role: 'STUDENT',
    });

    expect(res.status).toBe(201);
    expect(res.body.data.user.role).toBe('STUDENT');
    expect(res.body.data.user.passwordHash).toBeUndefined();
    expect(res.body.data.accessToken).toBeTruthy();

    const dup = await request(app).post('/api/v1/auth/register').send({
      email: 'alice@quizpulse.dev',
      username: 'alice_2',
      displayName: 'Alice Two',
      password: 'Password123',
    });
    expect(dup.status).toBe(409);

    const adminAttempt = await request(app).post('/api/v1/auth/register').send({
      email: 'hack@quizpulse.dev',
      username: 'hacker',
      displayName: 'Hacker',
      password: 'Password123',
      role: 'ADMIN',
    });
    expect(adminAttempt.status).toBe(400);
  });

  it('rotates refresh tokens and revokes entire family on reuse detection', async () => {
    const app = makeApp();
    const reg = await request(app).post('/api/v1/auth/register').send({
      email: 'bob@quizpulse.dev',
      username: 'bob_dev',
      displayName: 'Bob',
      password: 'Password123',
    });
    const token1 = reg.body.data.refreshToken as string;

    const rot1 = await request(app).post('/api/v1/auth/refresh').send({ refreshToken: token1 });
    expect(rot1.status).toBe(200);
    const token2 = rot1.body.data.refreshToken as string;
    expect(token2).not.toBe(token1);

    // Replay old token1 -> must detect reuse and revoke token2 as well
    const replay = await request(app).post('/api/v1/auth/refresh').send({ refreshToken: token1 });
    expect(replay.status).toBe(401);
    expect(authRepo.auditLogs.some((a) => a.action === 'AUTH_TOKEN_REUSE_DETECTED')).toBe(true);

    // Now even token2 (in the compromised family) must be rejected
    const afterRevoke = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: token2 });
    expect(afterRevoke.status).toBe(401);
  });

  it('enforces RBAC on admin categories and allows ADMIN creation', async () => {
    const app = makeApp();
    const reg = await request(app).post('/api/v1/auth/register').send({
      email: 'inst@quizpulse.dev',
      username: 'inst_1',
      displayName: 'Instructor',
      password: 'Password123',
      role: 'INSTRUCTOR',
    });

    const forbidden = await request(app)
      .post('/api/v1/admin/categories')
      .set('Authorization', `Bearer ${reg.body.data.accessToken}`)
      .send({ name: 'Physics' });
    expect(forbidden.status).toBe(403);

    // Promote user to ADMIN directly in repository and re-login
    const user = await authRepo.findUserByUsername('inst_1');
    user!.role = 'ADMIN';
    const adminLogin = await request(app).post('/api/v1/auth/login').send({
      emailOrUsername: 'inst_1',
      password: 'Password123',
    });

    const created = await request(app)
      .post('/api/v1/admin/categories')
      .set('Authorization', `Bearer ${adminLogin.body.data.accessToken}`)
      .send({ name: 'Quantum Computing', colorHex: '#06B6D4' });
    expect(created.status).toBe(201);
    expect(created.body.data.slug).toBe('quantum-computing');
  });

  it('supports password reset and invalidates active sessions', async () => {
    const app = makeApp();
    const reg = await request(app).post('/api/v1/auth/register').send({
      email: 'reset@quizpulse.dev',
      username: 'reset_user',
      displayName: 'Reset User',
      password: 'OldPassword1',
    });

    const forgot = await request(app)
      .post('/api/v1/auth/forgot-password')
      .send({ email: 'reset@quizpulse.dev' });
    expect(forgot.status).toBe(200);
    const debugToken = forgot.body.data.debugToken as string;
    expect(debugToken).toBeTruthy();

    const reset = await request(app).post('/api/v1/auth/reset-password').send({
      token: debugToken,
      newPassword: 'NewPassword2',
    });
    expect(reset.status).toBe(200);

    // Old password rejected, new password accepted
    const badLogin = await request(app).post('/api/v1/auth/login').send({
      emailOrUsername: 'reset_user',
      password: 'OldPassword1',
    });
    expect(badLogin.status).toBe(401);

    const goodLogin = await request(app).post('/api/v1/auth/login').send({
      emailOrUsername: 'reset_user',
      password: 'NewPassword2',
    });
    expect(goodLogin.status).toBe(200);

    // Old refresh token invalidated on password reset
    const oldRefresh = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: reg.body.data.refreshToken });
    expect(oldRefresh.status).toBe(401);
  });
});
