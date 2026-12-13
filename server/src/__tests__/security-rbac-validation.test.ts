import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { createInMemoryTestDeps } from './in-memory-stores.js';

describe('Security Audit: Rate Limiting, Zod Input Validation & RBAC Boundaries', () => {
  let deps: ReturnType<typeof createInMemoryTestDeps>;

  const makeApp = (options?: { disableRateLimit?: boolean }) =>
    createApp({
      ...deps,
      disableRateLimit: options?.disableRateLimit ?? true,
    });

  async function registerUser(
    app: ReturnType<typeof createApp>,
    input: {
      email: string;
      username: string;
      displayName: string;
      role: 'STUDENT' | 'INSTRUCTOR';
    },
  ) {
    const res = await request(app).post('/api/v1/auth/register').send({
      ...input,
      password: 'Password123',
    });
    expect(res.status).toBe(201);
    const userId = res.body.data.user.id as string;
    if (res.body.data.pendingApproval) {
      deps.authRepo.setUserStatus(userId, 'APPROVED');
      const login = await request(app).post('/api/v1/auth/login').send({
        emailOrUsername: input.username,
        password: 'Password123',
      });
      expect(login.status).toBe(200);
      return {
        token: login.body.data.accessToken as string,
        userId,
      };
    }
    return {
      token: res.body.data.accessToken as string,
      userId,
    };
  }

  async function promoteToAdmin(app: ReturnType<typeof createApp>, username: string) {
    const user = await deps.authRepo.findUserByUsername(username);
    expect(user).toBeTruthy();
    user!.role = 'ADMIN';
    user!.status = 'ACTIVE';
    const login = await request(app).post('/api/v1/auth/login').send({
      emailOrUsername: username,
      password: 'Password123',
    });
    expect(login.status).toBe(200);
    return {
      token: login.body.data.accessToken as string,
      userId: user!.id,
    };
  }

  beforeEach(() => {
    deps = createInMemoryTestDeps({
      checkPostgres: async () => true,
      checkRedis: async () => true,
    });
  });

  describe('1. Security Headers & Auth Rate Limiting', () => {
    it('disables x-powered-by and sets Helmet security headers', async () => {
      const app = makeApp();
      const res = await request(app).get('/api/v1/health');
      expect(res.status).toBe(200);
      expect(res.headers['x-powered-by']).toBeUndefined();
      expect(res.headers['x-content-type-options']).toBe('nosniff');
    });

    it('enforces auth rate limiting (max 40 requests / 15m) with standard RateLimit headers', async () => {
      const app = makeApp({ disableRateLimit: false });

      const first = await request(app).post('/api/v1/auth/login').send({
        emailOrUsername: 'nobody@quizpulse.dev',
        password: 'WrongPassword1',
      });
      expect(first.status).toBe(401);
      expect(first.headers['ratelimit-limit']).toBe('40');
      expect(first.headers['ratelimit-remaining']).toBe('39');

      for (let i = 0; i < 39; i += 1) {
        const res = await request(app).post('/api/v1/auth/login').send({
          emailOrUsername: 'nobody@quizpulse.dev',
          password: 'WrongPassword1',
        });
        expect(res.status).toBe(401);
      }

      const blocked = await request(app).post('/api/v1/auth/login').send({
        emailOrUsername: 'nobody@quizpulse.dev',
        password: 'WrongPassword1',
      });
      expect(blocked.status).toBe(429);
    });
  });

  describe('2. Zod Input Validation Across API Endpoints', () => {
    it('rejects malformed auth payloads (register, login, forgot-password, reset-password)', async () => {
      const app = makeApp();

      const badRegister = await request(app).post('/api/v1/auth/register').send({
        email: 'not-an-email',
        username: 'AB!',
        displayName: 'A',
        password: 'weak',
        role: 'ADMIN',
      });
      expect(badRegister.status).toBe(400);

      const badLogin = await request(app).post('/api/v1/auth/login').send({
        emailOrUsername: '',
        password: '',
      });
      expect(badLogin.status).toBe(400);

      const badForgot = await request(app).post('/api/v1/auth/forgot-password').send({
        email: 'bad-email',
      });
      expect(badForgot.status).toBe(400);

      const badReset = await request(app).post('/api/v1/auth/reset-password').send({
        token: 'short',
        newPassword: 'weak',
      });
      expect(badReset.status).toBe(400);
    });

    it('rejects invalid profile, quiz, question, attempt, session, and report payloads', async () => {
      const app = makeApp();
      const inst = await registerUser(app, {
        email: 'inst_val@quizpulse.dev',
        username: 'inst_val',
        displayName: 'Instructor Val',
        role: 'INSTRUCTOR',
      });
      const admin = await (async () => {
        await registerUser(app, {
          email: 'admin_val@quizpulse.dev',
          username: 'admin_val',
          displayName: 'Admin Val',
          role: 'INSTRUCTOR',
        });
        return promoteToAdmin(app, 'admin_val');
      })();

      const catRes = await request(app)
        .post('/api/v1/admin/categories')
        .set('Authorization', `Bearer ${admin.token}`)
        .send({ name: 'Security', colorHex: '#10B981' });
      expect(catRes.status).toBe(201);
      const categoryId = catRes.body.data.id as string;

      // Profile validation
      const badProfile = await request(app)
        .patch('/api/v1/users/me/profile')
        .set('Authorization', `Bearer ${inst.token}`)
        .send({ age: 3, avatarUrl: 'not-a-url' });
      expect(badProfile.status).toBe(400);

      // Quiz validation
      const badQuiz = await request(app)
        .post('/api/v1/quizzes')
        .set('Authorization', `Bearer ${inst.token}`)
        .send({ title: 'Hi', categoryId: 'not-a-uuid', passingScorePct: 150 });
      expect(badQuiz.status).toBe(400);

      const goodQuiz = await request(app)
        .post('/api/v1/quizzes')
        .set('Authorization', `Bearer ${inst.token}`)
        .send({ title: 'Valid Security Quiz', categoryId });
      expect(goodQuiz.status).toBe(201);
      const quizId = goodQuiz.body.data.id as string;

      // Question validation (TRUE_FALSE must have exactly 2 options and 1 correct)
      const badQuestion = await request(app)
        .post(`/api/v1/quizzes/${quizId}/questions`)
        .set('Authorization', `Bearer ${inst.token}`)
        .send({
          type: 'TRUE_FALSE',
          prompt: 'Is HTTP stateless?',
          options: [
            { label: 'True', isCorrect: true },
            { label: 'False', isCorrect: true },
          ],
        });
      expect(badQuestion.status).toBe(400);

      // Attempt answer validation
      const badAnswer = await request(app)
        .put('/api/v1/attempts/some-attempt/answers')
        .set('Authorization', `Bearer ${inst.token}`)
        .send({ questionId: 'invalid-uuid', selectedOptionIds: [] });
      expect(badAnswer.status).toBe(400);

      // Session validation & PIN validation
      const badSession = await request(app)
        .post('/api/v1/sessions')
        .set('Authorization', `Bearer ${inst.token}`)
        .send({ quizId: 'not-a-uuid', maxParticipants: 1 });
      expect(badSession.status).toBe(400);

      const badPin = await request(app).get('/api/v1/sessions/pin/12AB');
      expect(badPin.status).toBe(400);

      // Report validation (QUIZ report missing targetQuizId)
      const badReport = await request(app)
        .post('/api/v1/reports')
        .set('Authorization', `Bearer ${inst.token}`)
        .send({ targetType: 'QUIZ', reason: 'Spam' });
      expect(badReport.status).toBe(400);
    });
  });

  describe('3. RBAC & Ownership Boundaries Across All Modules', () => {
    it('blocks unauthenticated access to all protected routes with 401', async () => {
      const app = makeApp();
      const protectedCalls = [
        request(app).get('/api/v1/auth/me'),
        request(app).post('/api/v1/auth/logout'),
        request(app).get('/api/v1/users/me/profile'),
        request(app).get('/api/v1/quizzes/mine'),
        request(app).post('/api/v1/quizzes').send({}),
        request(app).get('/api/v1/question-bank'),
        request(app).get('/api/v1/attempts/mine'),
        request(app).get('/api/v1/sessions/mine'),
        request(app).post('/api/v1/sessions').send({}),
        request(app).get('/api/v1/gamification/me'),
        request(app).get('/api/v1/notifications'),
        request(app).post('/api/v1/reports').send({}),
        request(app).get('/api/v1/analytics/student/overview'),
        request(app).get('/api/v1/analytics/admin/overview'),
        request(app).get('/api/v1/admin/users'),
        request(app).post('/api/v1/admin/categories').send({}),
      ];

      const responses = await Promise.all(protectedCalls);
      for (const res of responses) {
        expect(res.status).toBe(401);
      }
    });

    it('enforces STUDENT < INSTRUCTOR < ADMIN role boundaries and resource ownership', async () => {
      const app = makeApp();
      const student = await registerUser(app, {
        email: 'stu_rbac@quizpulse.dev',
        username: 'stu_rbac',
        displayName: 'Student RBAC',
        role: 'STUDENT',
      });
      const inst1 = await registerUser(app, {
        email: 'inst1_rbac@quizpulse.dev',
        username: 'inst1_rbac',
        displayName: 'Instructor One',
        role: 'INSTRUCTOR',
      });
      const inst2 = await registerUser(app, {
        email: 'inst2_rbac@quizpulse.dev',
        username: 'inst2_rbac',
        displayName: 'Instructor Two',
        role: 'INSTRUCTOR',
      });
      await registerUser(app, {
        email: 'adm_rbac@quizpulse.dev',
        username: 'adm_rbac',
        displayName: 'Admin RBAC',
        role: 'INSTRUCTOR',
      });
      const admin = await promoteToAdmin(app, 'adm_rbac');

      const catRes = await request(app)
        .post('/api/v1/admin/categories')
        .set('Authorization', `Bearer ${admin.token}`)
        .send({ name: 'RBAC Category', colorHex: '#6366F1' });
      expect(catRes.status).toBe(201);
      const categoryId = catRes.body.data.id as string;

      const quizRes = await request(app)
        .post('/api/v1/quizzes')
        .set('Authorization', `Bearer ${inst1.token}`)
        .send({ title: 'Inst1 Private Draft', categoryId, isPublic: false });
      expect(quizRes.status).toBe(201);
      const quizId = quizRes.body.data.id as string;

      // STUDENT cannot access Instructor or Admin endpoints
      const studentForbidden = await Promise.all([
        request(app).get('/api/v1/quizzes/mine').set('Authorization', `Bearer ${student.token}`),
        request(app)
          .post('/api/v1/quizzes')
          .set('Authorization', `Bearer ${student.token}`)
          .send({ title: 'Unauthorized Quiz', categoryId }),
        request(app).get('/api/v1/question-bank').set('Authorization', `Bearer ${student.token}`),
        request(app).get('/api/v1/sessions/mine').set('Authorization', `Bearer ${student.token}`),
        request(app)
          .post('/api/v1/sessions')
          .set('Authorization', `Bearer ${student.token}`)
          .send({ quizId }),
        request(app)
          .get(`/api/v1/analytics/instructor/quizzes/${quizId}`)
          .set('Authorization', `Bearer ${student.token}`),
        request(app)
          .get('/api/v1/analytics/admin/overview')
          .set('Authorization', `Bearer ${student.token}`),
        request(app).get('/api/v1/admin/users').set('Authorization', `Bearer ${student.token}`),
      ]);
      for (const res of studentForbidden) {
        expect(res.status).toBe(403);
      }

      // INSTRUCTOR cannot access Admin endpoints
      const instAdminForbidden = await Promise.all([
        request(app).get('/api/v1/admin/users').set('Authorization', `Bearer ${inst1.token}`),
        request(app).get('/api/v1/admin/reports').set('Authorization', `Bearer ${inst1.token}`),
        request(app).get('/api/v1/admin/audit-logs').set('Authorization', `Bearer ${inst1.token}`),
        request(app)
          .get('/api/v1/analytics/admin/overview')
          .set('Authorization', `Bearer ${inst1.token}`),
        request(app)
          .post('/api/v1/admin/categories')
          .set('Authorization', `Bearer ${inst1.token}`)
          .send({ name: 'Illegal Cat' }),
      ]);
      for (const res of instAdminForbidden) {
        expect(res.status).toBe(403);
      }

      // INSTRUCTOR 2 cannot read/modify/delete INSTRUCTOR 1's draft quiz or analytics
      const crossOwnerForbidden = await Promise.all([
        request(app).get(`/api/v1/quizzes/${quizId}`).set('Authorization', `Bearer ${inst2.token}`),
        request(app)
          .patch(`/api/v1/quizzes/${quizId}`)
          .set('Authorization', `Bearer ${inst2.token}`)
          .send({ title: 'Hijacked' }),
        request(app)
          .post(`/api/v1/quizzes/${quizId}/publish`)
          .set('Authorization', `Bearer ${inst2.token}`),
        request(app).delete(`/api/v1/quizzes/${quizId}`).set('Authorization', `Bearer ${inst2.token}`),
        request(app)
          .get(`/api/v1/analytics/instructor/quizzes/${quizId}`)
          .set('Authorization', `Bearer ${inst2.token}`),
      ]);
      for (const res of crossOwnerForbidden) {
        expect(res.status).toBe(403);
      }

      // ADMIN cannot suspend their own account, but can suspend a student and block their token
      const selfSuspend = await request(app)
        .patch(`/api/v1/admin/users/${admin.userId}/status`)
        .set('Authorization', `Bearer ${admin.token}`)
        .send({ status: 'SUSPENDED', reason: 'Testing self-protection' });
      expect(selfSuspend.status).toBe(400);

      const suspendStudent = await request(app)
        .patch(`/api/v1/admin/users/${student.userId}/status`)
        .set('Authorization', `Bearer ${admin.token}`)
        .send({ status: 'SUSPENDED', reason: 'Policy violation' });
      expect(suspendStudent.status).toBe(200);

      const suspendedMe = await request(app)
        .get('/api/v1/auth/me')
        .set('Authorization', `Bearer ${student.token}`);
      expect(suspendedMe.status).toBe(403);
    });
  });
});
