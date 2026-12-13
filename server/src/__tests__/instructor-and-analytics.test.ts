import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { createInMemoryTestDeps } from './in-memory-stores.js';

describe('Instructor Tools, Question Bank Import/Export, Quiz Analytics & Leaderboards', () => {
  it('supports Question Bank bulk JSON import, filtering, editing, CSV/JSON export, and quiz import', async () => {
    const deps = createInMemoryTestDeps();
    const app = createApp(deps);

    const stemCategory = await deps.categoryRepo.create({
      name: 'STEM & Physics',
      slug: 'stem-physics',
      description: 'Math & Physics',
      icon: 'Atom',
      colorHex: '#06B6D4',
    });
    const csCategory = (await deps.categoryRepo.list(false))[0]!;

    const instReg = await request(app).post('/api/v1/auth/register').send({
      email: 'vedant.inst@quizpulse.dev',
      username: 'vedant_inst',
      displayName: 'Prof. Vedant',
      password: 'Password123',
      role: 'INSTRUCTOR',
    });
    expect(instReg.status).toBe(201);
    deps.authRepo.setUserStatus(instReg.body.data.user.id, 'APPROVED');
    const instLogin = await request(app).post('/api/v1/auth/login').send({
      emailOrUsername: 'vedant_inst',
      password: 'Password123',
    });
    const token = instLogin.body.data.accessToken as string;

    // 1. Bulk import sample dataset resolving both categorySlug and defaultCategoryId
    const importRes = await request(app)
      .post('/api/v1/question-bank/import')
      .set('Authorization', `Bearer ${token}`)
      .send({
        defaultCategoryId: csCategory.id,
        items: [
          {
            categorySlug: 'stem-physics',
            type: 'MCQ',
            difficulty: 'HARD',
            prompt: 'What is the SI unit of magnetic flux, "Weber"?',
            explanation: 'Magnetic flux is measured in Webers (Wb).',
            points: 120,
            timeLimitSec: 30,
            tags: ['physics', 'units'],
            options: [
              { label: 'Weber (Wb)', isCorrect: true },
              { label: 'Tesla (T)', isCorrect: false },
            ],
          },
          {
            type: 'TRUE_FALSE',
            difficulty: 'EASY',
            prompt: 'PostgreSQL B-Tree indexes support ordered DESC scans.',
            explanation: 'B-Tree indexes store keys in sorted order and can scan backward.',
            points: 100,
            timeLimitSec: 20,
            tags: ['postgresql'],
            options: [
              { label: 'True', isCorrect: true },
              { label: 'False', isCorrect: false },
            ],
          },
        ],
      });

    expect(importRes.status).toBe(201);
    expect(importRes.body.data.importedCount).toBe(2);
    const importedIds = (importRes.body.data.items as Array<{ id: string }>).map((i) => i.id);

    // 2. Filter bank items by difficulty & categoryId
    const filteredRes = await request(app)
      .get(`/api/v1/question-bank?categoryId=${stemCategory.id}&difficulty=HARD`)
      .set('Authorization', `Bearer ${token}`);
    expect(filteredRes.status).toBe(200);
    expect(filteredRes.body.data).toHaveLength(1);
    expect(filteredRes.body.data[0].prompt).toContain('magnetic flux');

    // 3. Edit bank item
    const editRes = await request(app)
      .patch(`/api/v1/question-bank/${importedIds[1]}`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        categoryId: csCategory.id,
        type: 'TRUE_FALSE',
        difficulty: 'MEDIUM',
        prompt: 'PostgreSQL composite B-Tree indexes support ordered DESC scans.',
        points: 110,
        timeLimitSec: 25,
        tags: ['postgresql', 'indexes'],
        options: [
          { label: 'True', isCorrect: true },
          { label: 'False', isCorrect: false },
        ],
      });
    expect(editRes.status).toBe(200);
    expect(editRes.body.data.difficulty).toBe('MEDIUM');

    // 4. Export JSON & CSV
    const exportJsonRes = await request(app)
      .get('/api/v1/question-bank/export?format=json')
      .set('Authorization', `Bearer ${token}`);
    expect(exportJsonRes.status).toBe(200);
    expect(exportJsonRes.body.data.count).toBe(2);

    const exportCsvRes = await request(app)
      .get('/api/v1/question-bank/export?format=csv')
      .set('Authorization', `Bearer ${token}`);
    expect(exportCsvRes.status).toBe(200);
    expect(exportCsvRes.headers['content-type']).toContain('text/csv');
    expect(exportCsvRes.text).toContain('prompt,type,difficulty,categoryName');
    expect(exportCsvRes.text).toContain('""Weber""');

    // 5. Create quiz -> import bank items -> reorder -> export quiz JSON
    const quizRes = await request(app)
      .post('/api/v1/quizzes')
      .set('Authorization', `Bearer ${token}`)
      .send({
        title: 'Database & Physics Mix',
        categoryId: csCategory.id,
        difficulty: 'MEDIUM',
        passingScorePct: 60,
      });
    expect(quizRes.status).toBe(201);
    const quizId = quizRes.body.data.id as string;

    // Publishing empty quiz must fail validation
    const emptyPubRes = await request(app)
      .post(`/api/v1/quizzes/${quizId}/publish`)
      .set('Authorization', `Bearer ${token}`);
    expect(emptyPubRes.status).toBe(400);

    const importToQuizRes = await request(app)
      .post(`/api/v1/quizzes/${quizId}/questions/import-bank`)
      .set('Authorization', `Bearer ${token}`)
      .send({ bankItemIds: importedIds });
    expect(importToQuizRes.status).toBe(201);
    expect(importToQuizRes.body.data).toHaveLength(2);

    const qIds = (importToQuizRes.body.data as Array<{ id: string }>).map((q) => q.id);
    const reorderRes = await request(app)
      .put(`/api/v1/quizzes/${quizId}/questions/reorder`)
      .set('Authorization', `Bearer ${token}`)
      .send({ orderedIds: [qIds[1]!, qIds[0]!] });
    expect(reorderRes.status).toBe(200);
    expect(reorderRes.body.data[0].id).toBe(qIds[1]);

    const quizExportRes = await request(app)
      .get(`/api/v1/quizzes/${quizId}/export`)
      .set('Authorization', `Bearer ${token}`);
    expect(quizExportRes.status).toBe(200);
    expect(quizExportRes.body.data.quiz.title).toBe('Database & Physics Mix');
    expect(quizExportRes.body.data.questions).toHaveLength(2);
  });

  it('computes accurate Quiz Analytics diagnostics, Attempt History, and Leaderboards across sample attempts', async () => {
    const deps = createInMemoryTestDeps();
    const app = createApp(deps);
    const categoryId = (await deps.categoryRepo.list(false))[0]!.id;

    // Register instructor & 2 students
    const instReg = await request(app).post('/api/v1/auth/register').send({
      email: 'elena@quizpulse.dev',
      username: 'elena_prof',
      displayName: 'Prof Elena',
      password: 'Password123',
      role: 'INSTRUCTOR',
    });
    deps.authRepo.setUserStatus(instReg.body.data.user.id, 'APPROVED');
    const instLogin = await request(app).post('/api/v1/auth/login').send({
      emailOrUsername: 'elena_prof',
      password: 'Password123',
    });
    const instToken = instLogin.body.data.accessToken as string;

    const stu1Reg = await request(app).post('/api/v1/auth/register').send({
      email: 'stu1@quizpulse.dev',
      username: 'student_one',
      displayName: 'Student One',
      password: 'Password123',
      role: 'STUDENT',
    });
    const stu1Token = stu1Reg.body.data.accessToken as string;

    const stu2Reg = await request(app).post('/api/v1/auth/register').send({
      email: 'stu2@quizpulse.dev',
      username: 'student_two',
      displayName: 'Student Two',
      password: 'Password123',
      role: 'STUDENT',
    });
    const stu2Token = stu2Reg.body.data.accessToken as string;

    // Instructor builds & publishes a 2-question quiz
    const quizRes = await request(app)
      .post('/api/v1/quizzes')
      .set('Authorization', `Bearer ${instToken}`)
      .send({ title: 'SQL Index Diagnostics', categoryId, passingScorePct: 60 });
    const quizId = quizRes.body.data.id as string;

    const q1Res = await request(app)
      .post(`/api/v1/quizzes/${quizId}/questions`)
      .set('Authorization', `Bearer ${instToken}`)
      .send({
        type: 'MCQ',
        prompt: 'Which index scans ordered timestamps fastest?',
        points: 100,
        options: [
          { label: 'B-Tree', isCorrect: true },
          { label: 'Unindexed heap', isCorrect: false },
        ],
      });
    const q2Res = await request(app)
      .post(`/api/v1/quizzes/${quizId}/questions`)
      .set('Authorization', `Bearer ${instToken}`)
      .send({
        type: 'TRUE_FALSE',
        prompt: 'SELECT * is optimal for large JSONB tables.',
        points: 100,
        options: [
          { label: 'True', isCorrect: false },
          { label: 'False', isCorrect: true },
        ],
      });
    const q1Id = q1Res.body.data.id as string;
    const q2Id = q2Res.body.data.id as string;

    await request(app)
      .post(`/api/v1/quizzes/${quizId}/publish`)
      .set('Authorization', `Bearer ${instToken}`);

    // Student 1 scores 100% (passes)
    const s1Att = await request(app)
      .post(`/api/v1/quizzes/${quizId}/attempts`)
      .set('Authorization', `Bearer ${stu1Token}`);
    const s1AttId = s1Att.body.data.id as string;
    const s1q1 = s1Att.body.data.questions.find((q: { id: string }) => q.id === q1Id);
    const s1q2 = s1Att.body.data.questions.find((q: { id: string }) => q.id === q2Id);
    await request(app)
      .put(`/api/v1/attempts/${s1AttId}/answers`)
      .set('Authorization', `Bearer ${stu1Token}`)
      .send({
        questionId: q1Id,
        selectedOptionIds: [s1q1.options.find((o: { label: string }) => o.label === 'B-Tree').id],
        timeSpentSec: 6,
      });
    await request(app)
      .put(`/api/v1/attempts/${s1AttId}/answers`)
      .set('Authorization', `Bearer ${stu1Token}`)
      .send({
        questionId: q2Id,
        selectedOptionIds: [s1q2.options.find((o: { label: string }) => o.label === 'False').id],
        timeSpentSec: 4,
      });
    await request(app)
      .post(`/api/v1/attempts/${s1AttId}/submit`)
      .set('Authorization', `Bearer ${stu1Token}`);

    // Student 2 scores 50% (Q1 correct, Q2 wrong -> fails 60% threshold)
    const s2Att = await request(app)
      .post(`/api/v1/quizzes/${quizId}/attempts`)
      .set('Authorization', `Bearer ${stu2Token}`);
    const s2AttId = s2Att.body.data.id as string;
    const s2q1 = s2Att.body.data.questions.find((q: { id: string }) => q.id === q1Id);
    const s2q2 = s2Att.body.data.questions.find((q: { id: string }) => q.id === q2Id);
    await request(app)
      .put(`/api/v1/attempts/${s2AttId}/answers`)
      .set('Authorization', `Bearer ${stu2Token}`)
      .send({
        questionId: q1Id,
        selectedOptionIds: [s2q1.options.find((o: { label: string }) => o.label === 'B-Tree').id],
        timeSpentSec: 12,
      });
    await request(app)
      .put(`/api/v1/attempts/${s2AttId}/answers`)
      .set('Authorization', `Bearer ${stu2Token}`)
      .send({
        questionId: q2Id,
        selectedOptionIds: [s2q2.options.find((o: { label: string }) => o.label === 'True').id],
        timeSpentSec: 8,
      });
    await request(app)
      .post(`/api/v1/attempts/${s2AttId}/submit`)
      .set('Authorization', `Bearer ${stu2Token}`);

    // Student cannot read instructor analytics
    const forbiddenAnalytics = await request(app)
      .get(`/api/v1/analytics/instructor/quizzes/${quizId}`)
      .set('Authorization', `Bearer ${stu1Token}`);
    expect(forbiddenAnalytics.status).toBe(403);

    // Instructor analytics match sample dataset
    const analyticsRes = await request(app)
      .get(`/api/v1/analytics/instructor/quizzes/${quizId}`)
      .set('Authorization', `Bearer ${instToken}`);
    expect(analyticsRes.status).toBe(200);
    const analytics = analyticsRes.body.data;
    expect(analytics.totalAttempts).toBe(2);
    expect(analytics.averageScorePct).toBe(75);
    expect(analytics.passRatePct).toBe(50);
    expect(analytics.questionStats[0].correctRatePct).toBe(100);
    expect(analytics.questionStats[0].avgTimeSpentSec).toBe(9);
    expect(analytics.questionStats[1].correctRatePct).toBe(50);
    expect(analytics.questionStats[1].avgTimeSpentSec).toBe(6);
    expect(analytics.scoreDistribution).toEqual([
      { bucket: '0-39%', count: 0 },
      { bucket: '40-59%', count: 1 },
      { bucket: '60-79%', count: 0 },
      { bucket: '80-100%', count: 1 },
    ]);
    expect(analytics.recentAttempts).toHaveLength(2);

    // Student attempt history & Global Leaderboard
    const historyRes = await request(app)
      .get('/api/v1/attempts/mine')
      .set('Authorization', `Bearer ${stu1Token}`);
    expect(historyRes.status).toBe(200);
    expect(historyRes.body.data).toHaveLength(1);
    expect(historyRes.body.data[0].accuracyPct).toBe(100);

    const lbRes = await request(app).get('/api/v1/leaderboards/global?limit=10');
    expect(lbRes.status).toBe(200);
    expect(lbRes.body.data[0].username).toBe('student_one');
    expect(lbRes.body.data[0].totalXp).toBeGreaterThan(lbRes.body.data[1].totalXp);
  });
});
