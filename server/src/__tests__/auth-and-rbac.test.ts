import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { createInMemoryTestDeps } from './in-memory-stores.js';

describe('QuizPulse API Foundation, Auth Rotation & RBAC', () => {
  let pgUp = true;
  let redisUp = false;
  let deps: ReturnType<typeof createInMemoryTestDeps>;

  const makeApp = () => createApp(deps);

  beforeEach(() => {
    pgUp = true;
    redisUp = false;
    deps = createInMemoryTestDeps({
      checkPostgres: async () => pgUp,
      checkRedis: async () => redisUp,
    });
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

    const replay = await request(app).post('/api/v1/auth/refresh').send({ refreshToken: token1 });
    expect(replay.status).toBe(401);
    expect(deps.authRepo.auditLogs.some((a) => a.action === 'AUTH_TOKEN_REUSE_DETECTED')).toBe(true);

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
    expect(reg.status).toBe(201);
    expect(reg.body.data.pendingApproval).toBe(true);

    deps.authRepo.setUserStatus(reg.body.data.user.id, 'APPROVED');
    const instLogin = await request(app).post('/api/v1/auth/login').send({
      emailOrUsername: 'inst_1',
      password: 'Password123',
    });

    const forbidden = await request(app)
      .post('/api/v1/admin/categories')
      .set('Authorization', `Bearer ${instLogin.body.data.accessToken}`)
      .send({ name: 'Physics' });
    expect(forbidden.status).toBe(403);

    const user = await deps.authRepo.findUserByUsername('inst_1');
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

    const oldRefresh = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: reg.body.data.refreshToken });
    expect(oldRefresh.status).toBe(401);
  });
});
