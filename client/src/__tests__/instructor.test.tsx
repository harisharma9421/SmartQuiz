import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../App';
import { parseQuestionBankPayload, SAMPLE_BANK_IMPORT_DATASET } from '../lib/question-bank-io';
import { useAuthStore } from '../store/auth.store';

function renderWithRouter(initialRoute: string) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialRoute]}>
        <AppRoutes />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function setInstructorSession() {
  useAuthStore.getState().setSession('instructor-jwt-token', {
    id: 'inst-1',
    email: 'instructor@quizpulse.dev',
    username: 'prof_henderson',
    displayName: 'Prof. Elena Henderson',
    role: 'INSTRUCTOR',
    status: 'ACTIVE',
    avatarUrl: null,
    country: 'United Kingdom',
    age: null,
    educationStatus: 'EDUCATOR',
    gender: 'FEMALE',
    quote: null,
    bio: null,
    totalXp: 0,
    level: 1,
    preferences: {},
    createdAt: new Date().toISOString(),
  });
}

describe('Instructor Tools: Quiz Builder, Question Bank Import/Export & Quiz Analytics', () => {
  beforeEach(() => {
    useAuthStore.getState().clearSession();
    vi.restoreAllMocks();
  });

  it('parses both JSON and CSV sample datasets for Question Bank bulk import', () => {
    const fromJson = parseQuestionBankPayload(JSON.stringify(SAMPLE_BANK_IMPORT_DATASET));
    expect(fromJson).toHaveLength(3);
    expect(fromJson[0]?.categorySlug).toBe('computer-science');

    const csvSample = [
      'prompt,type,difficulty,categorySlug,points,timeLimitSec,explanation,tags,optionA,optionB,optionC,optionD,correctOptions',
      '"What is a B-Tree index, primarily?",MCQ,MEDIUM,computer-science,100,30,"Balanced tree for range scans",postgres|indexes,Balanced search tree,Hash map,Queue,Graph,A',
      'Redis stores data in RAM.,TRUE_FALSE,EASY,computer-science,100,20,In-memory data store,redis,True,False,,,A',
    ].join('\n');

    const fromCsv = parseQuestionBankPayload(csvSample);
    expect(fromCsv).toHaveLength(2);
    expect(fromCsv[0]?.prompt).toBe('What is a B-Tree index, primarily?');
    expect(fromCsv[0]?.options[0]?.isCorrect).toBe(true);
    expect(fromCsv[1]?.type).toBe('TRUE_FALSE');
  });

  it('validates QuestionBankPage filters and bulk import with sample dataset', async () => {
    const user = userEvent.setup();
    setInstructorSession();

    const importSpy = vi.fn();
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = typeof input === 'string' ? input : input instanceof Request ? input.url : String(input);
      if (url.includes('/categories')) {
        return new Response(
          JSON.stringify({
            success: true,
            data: [{ id: 'cat-cs', name: 'Computer Science', slug: 'computer-science' }],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.includes('/question-bank/import')) {
        importSpy(JSON.parse(String(init?.body ?? '{}')));
        return new Response(
          JSON.stringify({ success: true, data: { importedCount: 3, items: [] } }),
          { status: 201, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.includes('/question-bank')) {
        return new Response(
          JSON.stringify({
            success: true,
            data: [
              {
                id: 'b-1',
                ownerId: 'inst-1',
                categoryId: 'cat-cs',
                categoryName: 'Computer Science',
                type: 'MCQ',
                difficulty: 'MEDIUM',
                prompt: 'Which HTTP status code creates a resource?',
                explanation: null,
                mediaUrl: null,
                defaultPoints: 100,
                defaultTimeLimitSec: 30,
                tags: ['http'],
                options: [
                  { id: 'o1', label: '201 Created', isCorrect: true, orderIndex: 0 },
                  { id: 'o2', label: '404 Not Found', isCorrect: false, orderIndex: 1 },
                ],
                createdAt: new Date().toISOString(),
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response(JSON.stringify({ success: true, data: { items: [], unreadCount: 0 } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });

    renderWithRouter('/instructor/question-bank');
    expect(await screen.findByText(/Which HTTP status code creates a resource\?/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Import JSON \/ CSV/i }));
    await user.click(screen.getByRole('button', { name: /Load Sample Dataset/i }));
    expect(await screen.findByText(/Ready to import 3 validated question\(s\)/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Import 3 Questions/i }));
    expect(importSpy).toHaveBeenCalledTimes(1);
    expect(await screen.findByText(/Imported 3 question\(s\) into your Question Bank/i)).toBeInTheDocument();
  });

  it('validates QuizBuilderPage question editing and Add New Question without overwriting draft state', async () => {
    const user = userEvent.setup();
    setInstructorSession();

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input instanceof Request ? input.url : String(input);
      if (url.includes('/categories')) {
        return new Response(
          JSON.stringify({
            success: true,
            data: [{ id: 'cat-cs', name: 'Computer Science', slug: 'computer-science' }],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.includes('/quizzes/quiz-1/questions')) {
        return new Response(
          JSON.stringify({
            success: true,
            data: [
              {
                id: 'q-1',
                quizId: 'quiz-1',
                bankItemId: null,
                type: 'MCQ',
                prompt: 'Existing Question One',
                explanation: 'Explanation 1',
                mediaUrl: null,
                points: 100,
                timeLimitSec: 30,
                orderIndex: 0,
                options: [
                  { id: 'o1', label: 'Alpha', isCorrect: true, orderIndex: 0 },
                  { id: 'o2', label: 'Beta', isCorrect: false, orderIndex: 1 },
                ],
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.includes('/quizzes/quiz-1')) {
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              id: 'quiz-1',
              title: 'Distributed Systems Fundamentals',
              slug: 'distributed-systems-fundamentals',
              description: 'Test description',
              difficulty: 'MEDIUM',
              status: 'DRAFT',
              isPublic: true,
              timeLimitSec: 600,
              defaultQuestionTimeSec: 30,
              passingScorePct: 60,
              maxAttempts: null,
              shuffleQuestions: false,
              shuffleOptions: true,
              showExplanations: true,
              tags: [],
              questionCount: 1,
              totalPoints: 100,
              attemptCount: 0,
              category: { id: 'cat-cs', name: 'Computer Science', slug: 'computer-science', colorHex: '#6366F1' },
              creator: { id: 'inst-1', username: 'prof_henderson', displayName: 'Prof. Elena Henderson' },
              publishedAt: null,
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response(JSON.stringify({ success: true, data: { items: [], unreadCount: 0 } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });

    renderWithRouter('/instructor/quizzes/quiz-1/edit');
    expect(await screen.findByDisplayValue('Existing Question One')).toBeInTheDocument();

    // Clicking Add New Question should keep blank form (not snap back to Existing Question One)
    await user.click(screen.getByRole('button', { name: /Add New Question/i }));
    expect(screen.getByPlaceholderText(/Write a clear question prompt/i)).toHaveValue('');
    expect(screen.getByRole('button', { name: /Add Question to Quiz/i })).toBeInTheDocument();
  });

  it('validates QuizAnalyticsPage diagnostics dashboard with sample metrics and recent attempts', async () => {
    setInstructorSession();

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input instanceof Request ? input.url : String(input);
      if (url.includes('/analytics/instructor/quizzes/quiz-1')) {
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              quizId: 'quiz-1',
              quizTitle: 'Distributed Systems Fundamentals',
              quizStatus: 'PUBLISHED',
              difficulty: 'MEDIUM',
              passingScorePct: 60,
              totalAttempts: 4,
              averageScorePct: 78.5,
              passRatePct: 75,
              averageDurationSec: 112,
              scoreDistribution: [
                { bucket: '0-39%', count: 0 },
                { bucket: '40-59%', count: 1 },
                { bucket: '60-79%', count: 1 },
                { bucket: '80-100%', count: 2 },
              ],
              questionStats: [
                {
                  questionId: 'q-1',
                  prompt: 'How does Raft elect a new leader?',
                  answeredCount: 4,
                  correctRatePct: 72,
                  avgTimeSpentSec: 18,
                },
              ],
              recentAttempts: [
                {
                  attemptId: 'att-1',
                  displayName: 'Alex Rivera',
                  username: 'alex_scholar',
                  scorePct: 100,
                  passed: true,
                  durationSec: 95,
                  submittedAt: '2026-12-01T12:00:00.000Z',
                },
              ],
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response(JSON.stringify({ success: true, data: { items: [], unreadCount: 0 } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });

    renderWithRouter('/instructor/quizzes/quiz-1/analytics');
    expect(await screen.findByText(/Distributed Systems Fundamentals — Diagnostics/i)).toBeInTheDocument();
    expect(screen.getByText('78.5%')).toBeInTheDocument();
    expect(screen.getByText('75%')).toBeInTheDocument();
    expect(screen.getByText('72%')).toBeInTheDocument();
    expect(screen.getByText('Balanced')).toBeInTheDocument();
    expect(screen.getByText('Score Distribution')).toBeInTheDocument();
    expect(screen.getByText(/How does Raft elect a new leader\?/i)).toBeInTheDocument();
    expect(screen.getByText('Alex Rivera')).toBeInTheDocument();
    expect(screen.getByText('PASSED')).toBeInTheDocument();
  });
});
