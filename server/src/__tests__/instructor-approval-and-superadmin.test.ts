import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { createInMemoryTestDeps } from './in-memory-stores.js';

describe('Instructor Approval Workflow, Super Admin RBAC & Profile Email Enforcement', () => {
  let deps: ReturnType<typeof createInMemoryTestDeps>;

  const makeApp = () => createApp({ ...deps, disableRateLimit: true });

  beforeEach(() => {
    deps = createInMemoryTestDeps({
      checkPostgres: async () => true,
      checkRedis: async () => true,
    });
  });

  it('registers instructor as PENDING without issuing tokens and blocks login until approved', async () => {
    const app = makeApp();
    const reg = await request(app).post('/api/v1/auth/register').send({
      email: 'pending_inst@quizpulse.dev',
      username: 'pending_inst',
      displayName: 'Pending Instructor',
      password: 'Password123',
      role: 'INSTRUCTOR',
    });

    expect(reg.status).toBe(201);
    expect(reg.body.data.pendingApproval).toBe(true);
    expect(reg.body.data.accessToken).toBeUndefined();
    expect(reg.body.data.message).toContain('awaiting Super Admin approval');

    // Pending login must be blocked with 403
    const pendingLogin = await request(app).post('/api/v1/auth/login').send({
      emailOrUsername: 'pending_inst@quizpulse.dev',
      password: 'Password123',
    });
    expect(pendingLogin.status).toBe(403);

    // Approve instructor -> login succeeds and instructor routes work
    deps.authRepo.setUserStatus(reg.body.data.user.id, 'APPROVED');
    const approvedLogin = await request(app).post('/api/v1/auth/login').send({
      emailOrUsername: 'pending_inst@quizpulse.dev',
      password: 'Password123',
    });
    expect(approvedLogin.status).toBe(200);
    const token = approvedLogin.body.data.accessToken as string;
    expect(token).toBeTruthy();

    const bankRes = await request(app)
      .get('/api/v1/question-bank')
      .set('Authorization', `Bearer ${token}`);
    expect(bankRes.status).toBe(200);
  });

  it('blocks REJECTED and SUSPENDED instructors at login and invalidates active JWT access immediately', async () => {
    const app = makeApp();
    const reg = await request(app).post('/api/v1/auth/register').send({
      email: 'inst_lifecycle@quizpulse.dev',
      username: 'inst_life',
      displayName: 'Lifecycle Instructor',
      password: 'Password123',
      role: 'INSTRUCTOR',
    });
    const userId = reg.body.data.user.id as string;

    // Rejected status blocks login
    deps.authRepo.setUserStatus(userId, 'REJECTED');
    const rejLogin = await request(app).post('/api/v1/auth/login').send({
      emailOrUsername: 'inst_life',
      password: 'Password123',
    });
    expect(rejLogin.status).toBe(403);

    // Approved -> get active token -> then suspend -> existing token is rejected immediately
    deps.authRepo.setUserStatus(userId, 'APPROVED');
    const okLogin = await request(app).post('/api/v1/auth/login').send({
      emailOrUsername: 'inst_life',
      password: 'Password123',
    });
    expect(okLogin.status).toBe(200);
    const token = okLogin.body.data.accessToken as string;

    deps.authRepo.setUserStatus(userId, 'SUSPENDED');
    const blockedApi = await request(app)
      .get('/api/v1/question-bank')
      .set('Authorization', `Bearer ${token}`);
    expect(blockedApi.status).toBe(403);

    const susLogin = await request(app).post('/api/v1/auth/login').send({
      emailOrUsername: 'inst_life',
      password: 'Password123',
    });
    expect(susLogin.status).toBe(403);
  });

  it('rejects public SUPER_ADMIN registration and protects /api/v1/super-admin from non-super-admins', async () => {
    const app = makeApp();

    const badReg = await request(app).post('/api/v1/auth/register').send({
      email: 'rogue_super@quizpulse.dev',
      username: 'rogue_super',
      displayName: 'Rogue Super',
      password: 'Password123',
      role: 'SUPER_ADMIN',
    });
    expect(badReg.status).toBe(400);

    // Student & Admin cannot access /api/v1/super-admin/*
    const stuReg = await request(app).post('/api/v1/auth/register').send({
      email: 'stu_sa@quizpulse.dev',
      username: 'stu_sa',
      displayName: 'Student SA',
      password: 'Password123',
      role: 'STUDENT',
    });
    expect(stuReg.status).toBe(201);
    const stuToken = stuReg.body.data.accessToken as string;

    const stuForbidden = await request(app)
      .get('/api/v1/super-admin/overview')
      .set('Authorization', `Bearer ${stuToken}`);
    expect(stuForbidden.status).toBe(403);

    deps.authRepo.setUserRole(stuReg.body.data.user.id, 'ADMIN');
    const adminLogin = await request(app).post('/api/v1/auth/login').send({
      emailOrUsername: 'stu_sa',
      password: 'Password123',
    });
    const adminForbidden = await request(app)
      .get('/api/v1/super-admin/instructors')
      .set('Authorization', `Bearer ${adminLogin.body.data.accessToken}`);
    expect(adminForbidden.status).toBe(403);
  });

  it('supports updating profile email and Email OTP verification endpoints', async () => {
    const app = makeApp();
    const stuReg = await request(app).post('/api/v1/auth/register').send({
      email: 'verify_me@quizpulse.dev',
      username: 'verify_me',
      displayName: 'Verify Student',
      password: 'Password123',
      role: 'STUDENT',
    });
    const token = stuReg.body.data.accessToken as string;

    const patchRes = await request(app)
      .patch('/api/v1/users/me/profile')
      .set('Authorization', `Bearer ${token}`)
      .send({ email: 'updated_email@quizpulse.dev' });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.data.email).toBe('updated_email@quizpulse.dev');

    const otpSend = await request(app)
      .post('/api/v1/users/me/email/send-otp')
      .set('Authorization', `Bearer ${token}`)
      .send({ email: 'updated_email@quizpulse.dev' });
    expect(otpSend.status).toBe(200);
    expect(otpSend.body.data.sent).toBe(true);

    const badVerify = await request(app)
      .post('/api/v1/users/me/email/verify-otp')
      .set('Authorization', `Bearer ${token}`)
      .send({ otp: '000000' });
    expect(badVerify.status).toBe(400);
  });
});
