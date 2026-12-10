import http from 'node:http';
import { io as createSocketClient } from 'socket.io-client';
import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { createLiveSocketServer, type LiveRoomCoordinator } from '../modules/sessions/live.gateway.js';
import { createInMemoryTestDeps } from './in-memory-stores.js';

describe('QuizPulse End-to-End Quiz Engine, Gamification, Moderation & Live Multiplayer', () => {
  let httpServer: http.Server | null = null;

  afterEach(async () => {
    if (httpServer) {
      await new Promise<void>((resolve) => httpServer!.close(() => resolve()));
      httpServer = null;
    }
  });

  it('runs instructor quiz authoring -> bank import -> publish -> student attempt without leaking answers -> XP & badge award -> admin moderation', async () => {
    const deps = createInMemoryTestDeps();
    const app = createApp(deps);
    const categories = await deps.categoryRepo.list(false);
    const categoryId = categories[0]!.id;

    // 1. Register Instructor & Student
    const instReg = await request(app).post('/api/v1/auth/register').send({
      email: 'prof@quizpulse.dev',
      username: 'prof_1',
      displayName: 'Prof Elena',
      password: 'Password123',
      role: 'INSTRUCTOR',
    });
    const instToken = instReg.body.data.accessToken as string;

    const stuReg = await request(app).post('/api/v1/auth/register').send({
      email: 'alex@quizpulse.dev',
      username: 'alex_1',
      displayName: 'Alex Student',
      password: 'Password123',
      role: 'STUDENT',
    });
    const stuToken = stuReg.body.data.accessToken as string;

    // 2. Create Quiz & Question Bank item & import
    const quizRes = await request(app)
      .post('/api/v1/quizzes')
      .set('Authorization', `Bearer ${instToken}`)
      .send({
        title: 'Systems Mastery',
        categoryId,
        difficulty: 'MEDIUM',
        timeLimitSec: 300,
      });
    expect(quizRes.status).toBe(201);
    const quizId = quizRes.body.data.id as string;

    const bankRes = await request(app)
      .post('/api/v1/question-bank')
      .set('Authorization', `Bearer ${instToken}`)
      .send({
        categoryId,
        type: 'TRUE_FALSE',
        difficulty: 'EASY',
        prompt: 'Redis runs primarily in memory.',
        explanation: 'Redis keeps datasets in RAM for sub-millisecond reads.',
        points: 100,
        options: [
          { label: 'True', isCorrect: true },
          { label: 'False', isCorrect: false },
        ],
      });
    expect(bankRes.status).toBe(201);

    const importRes = await request(app)
      .post(`/api/v1/quizzes/${quizId}/questions/import-bank`)
      .set('Authorization', `Bearer ${instToken}`)
      .send({ bankItemIds: [bankRes.body.data.id] });
    expect(importRes.status).toBe(201);
    expect(importRes.body.data).toHaveLength(1);

    // 3. Publish quiz
    const pubRes = await request(app)
      .post(`/api/v1/quizzes/${quizId}/publish`)
      .set('Authorization', `Bearer ${instToken}`);
    expect(pubRes.status).toBe(200);
    expect(pubRes.body.data.status).toBe('PUBLISHED');

    // 4. Student starts attempt -> verify NO isCorrect or explanation leaked!
    const startRes = await request(app)
      .post(`/api/v1/quizzes/${quizId}/attempts`)
      .set('Authorization', `Bearer ${stuToken}`);
    expect(startRes.status).toBe(201);
    const attempt = startRes.body.data;
    expect(attempt.questions).toHaveLength(1);
    expect(attempt.questions[0].explanation).toBeUndefined();
    expect(attempt.questions[0].options[0].isCorrect).toBeUndefined();

    // 5. Submit correct answer & finalize attempt
    const trueOpt = attempt.questions[0].options.find((o: { label: string }) => o.label === 'True');
    const saveRes = await request(app)
      .put(`/api/v1/attempts/${attempt.id}/answers`)
      .set('Authorization', `Bearer ${stuToken}`)
      .send({ questionId: attempt.questions[0].id, selectedOptionIds: [trueOpt.id], timeSpentSec: 4 });
    expect(saveRes.status).toBe(200);

    const submitRes = await request(app)
      .post(`/api/v1/attempts/${attempt.id}/submit`)
      .set('Authorization', `Bearer ${stuToken}`);
    expect(submitRes.status).toBe(200);
    expect(submitRes.body.data.passed).toBe(true);
    expect(submitRes.body.data.accuracyPct).toBe(100);
    expect(submitRes.body.data.items[0].explanation).toContain('RAM');

    // 6. Verify Gamification & Notification unlocked
    const gamRes = await request(app)
      .get('/api/v1/gamification/me')
      .set('Authorization', `Bearer ${stuToken}`);
    expect(gamRes.status).toBe(200);
    expect(gamRes.body.data.totalXp).toBeGreaterThan(0);
    expect(gamRes.body.data.achievements.some((a: { unlocked: boolean }) => a.unlocked)).toBe(true);

    const notifRes = await request(app)
      .get('/api/v1/notifications')
      .set('Authorization', `Bearer ${stuToken}`);
    expect(notifRes.status).toBe(200);
    expect(notifRes.body.data.unreadCount).toBeGreaterThan(0);

    // 7. Student files report -> Admin resolves & records audit log
    const repRes = await request(app)
      .post('/api/v1/reports')
      .set('Authorization', `Bearer ${stuToken}`)
      .send({ targetType: 'QUIZ', targetQuizId: quizId, reason: 'Typo in option' });
    expect(repRes.status).toBe(201);

    const adminUser = await deps.authRepo.findUserByUsername('prof_1');
    adminUser!.role = 'ADMIN';
    const adminLogin = await request(app).post('/api/v1/auth/login').send({
      emailOrUsername: 'prof_1',
      password: 'Password123',
    });
    const adminToken = adminLogin.body.data.accessToken as string;

    const resolveRes = await request(app)
      .patch(`/api/v1/admin/reports/${repRes.body.data.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'RESOLVED', resolutionNote: 'Fixed typo' });
    expect(resolveRes.status).toBe(200);

    const logsRes = await request(app)
      .get('/api/v1/admin/audit-logs')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(logsRes.status).toBe(200);
    expect(logsRes.body.data.some((l: { action: string }) => l.action === 'REPORT_RESOLVED')).toBe(
      true,
    );
  });

  it('orchestrates a real-time Socket.IO multiplayer room from lobby through podium', async () => {
    let coordinatorRef: LiveRoomCoordinator | null = null;
    const deps = createInMemoryTestDeps({ getCoordinator: () => coordinatorRef });
    const app = createApp(deps);
    httpServer = http.createServer(app);
    const { io, coordinator } = await createLiveSocketServer(httpServer, deps.sessionStore);
    coordinatorRef = coordinator;

    await new Promise<void>((resolve) => httpServer!.listen(0, resolve));
    const port = (httpServer.address() as { port: number }).port;
    const baseUrl = `http://127.0.0.1:${port}`;

    // Register Instructor & publish a 1-question quiz
    const instReg = await request(app).post('/api/v1/auth/register').send({
      email: 'host@quizpulse.dev',
      username: 'host_1',
      displayName: 'Host',
      password: 'Password123',
      role: 'INSTRUCTOR',
    });
    const hostToken = instReg.body.data.accessToken as string;
    const catId = (await deps.categoryRepo.list(false))[0]!.id;

    const quizRes = await request(app)
      .post('/api/v1/quizzes')
      .set('Authorization', `Bearer ${hostToken}`)
      .send({ title: 'Live Battle', categoryId: catId });
    const quizId = quizRes.body.data.id as string;

    await request(app)
      .post(`/api/v1/quizzes/${quizId}/questions`)
      .set('Authorization', `Bearer ${hostToken}`)
      .send({
        type: 'MCQ',
        prompt: '2 + 2 = ?',
        points: 1000,
        timeLimitSec: 15,
        options: [
          { label: '4', isCorrect: true },
          { label: '5', isCorrect: false },
        ],
      });
    await request(app)
      .post(`/api/v1/quizzes/${quizId}/publish`)
      .set('Authorization', `Bearer ${hostToken}`);

    const sessionRes = await request(app)
      .post('/api/v1/sessions')
      .set('Authorization', `Bearer ${hostToken}`)
      .send({ quizId });
    expect(sessionRes.status).toBe(201);
    const pin = sessionRes.body.data.pinCode as string;
    expect(pin).toMatch(/^\d{6}$/);

    const hostSocket = createSocketClient(`${baseUrl}/live`, {
      auth: { token: hostToken, pin },
      transports: ['websocket'],
    });
    const playerSocket = createSocketClient(`${baseUrl}/live`, {
      auth: { pin },
      transports: ['websocket'],
    });
    const playerJoinedPromise = new Promise<string>((resolve) => {
      hostSocket.once('room:player_joined', ({ participant }) => resolve(participant.id));
    });

    await new Promise<void>((resolve) => {
      let joined = 0;
      hostSocket.on('room:state', () => {
        joined += 1;
        if (joined === 2) resolve();
      });
      playerSocket.on('room:state', () => {
        joined += 1;
        if (joined === 2) resolve();
      });
      hostSocket.emit('room:join', { pin, nickname: 'Host' });
      playerSocket.emit('room:join', { pin, nickname: 'PlayerOne' });
    });

    const playerId = await playerJoinedPromise;
    const playerLeftPromise = new Promise<{ participantId: string; count: number }>((resolve) => {
      hostSocket.once('room:player_left', resolve);
    });
    playerSocket.disconnect();
    expect(await playerLeftPromise).toEqual({ participantId: playerId, count: 0 });

    const reconnectedSocket = createSocketClient(`${baseUrl}/live`, {
      auth: { pin },
      transports: ['websocket'],
      reconnection: false,
    });
    const reconnectedState = await new Promise<{
      participants: Array<{ id: string; nickname: string; isConnected: boolean }>;
    }>((resolve) => {
      reconnectedSocket.once('room:state', resolve);
      reconnectedSocket.emit('room:join', { pin, nickname: 'PlayerOne' });
    });
    expect(reconnectedState.participants.find((p) => p.id === playerId)).toMatchObject({
      id: playerId,
      nickname: 'PlayerOne',
      isConnected: true,
    });

    const podiumPromise = new Promise<{ podium: Array<{ nickname: string; score: number }> }>(
      (resolve) => {
        reconnectedSocket.on('session:ended', resolve);
      },
    );

    const revealPromise = new Promise<{ correctOptionIds: string[] }>((resolve) => {
      reconnectedSocket.on('question:reveal', resolve);
    });

    const leaderboardPromise = new Promise<{ topPlayers: Array<{ nickname: string; score: number }> }>(
      (resolve) => {
        reconnectedSocket.on('leaderboard:update', resolve);
      },
    );

    reconnectedSocket.on('question:start', (q) => {
      expect((q.question.options[0] as { isCorrect?: boolean }).isCorrect).toBeUndefined();
      const opt4 = q.question.options.find((o) => o.label === '4')!;
      reconnectedSocket.emit('player:answer', {
        pin,
        questionId: q.question.id,
        selectedOptionIds: [opt4.id],
      });
    });

    hostSocket.emit('host:start', { pin });
    const revealed = await revealPromise;
    expect(revealed.correctOptionIds).toHaveLength(1);
    const leaderboard = await leaderboardPromise;
    expect(leaderboard.topPlayers[0]).toMatchObject({ nickname: 'PlayerOne' });

    hostSocket.emit('host:next', { pin });
    const ended = await podiumPromise;
    expect(ended.podium[0]?.nickname).toBe('PlayerOne');
    expect(ended.podium[0]?.score).toBeGreaterThan(0);

    hostSocket.disconnect();
    reconnectedSocket.disconnect();
    io.close();
  });
});
