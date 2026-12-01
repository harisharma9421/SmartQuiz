import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../App';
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

describe('QuizPulse Stitch-Converted React UI End-to-End', () => {
  beforeEach(() => {
    useAuthStore.getState().clearSession();
    vi.restoreAllMocks();
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input instanceof Request ? input.url : String(input);

      if (url.includes('/gamification/me')) {
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              totalXp: 250,
              level: 2,
              currentLevelFloorXp: 100,
              nextLevelXp: 400,
              progressPct: 50,
              streak: { currentStreak: 4, longestStreak: 6, lastActivityDate: '2026-12-01' },
              achievements: [],
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }

      if (url.includes('/analytics/student/overview')) {
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              totalAttempts: 3,
              totalQuestionsAnswered: 20,
              totalCorrect: 17,
              averageAccuracyPct: 85,
              passRatePct: 100,
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }

      if (url.includes('/attempts/att-1')) {
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              id: 'att-1',
              quizId: 'q-1',
              quizTitle: 'Distributed Systems Fundamentals',
              quizDifficulty: 'MEDIUM',
              status: 'IN_PROGRESS',
              totalQuestions: 1,
              maxScore: 100,
              startedAt: new Date().toISOString(),
              expiresAt: null,
              remainingSec: null,
              questions: [
                {
                  id: 'ques-1',
                  type: 'MCQ',
                  prompt: 'Which queue runs first in Node.js?',
                  mediaUrl: null,
                  points: 100,
                  timeLimitSec: 30,
                  options: [
                    { id: 'o1', label: 'process.nextTick', orderIndex: 0 },
                    { id: 'o2', label: 'Timers phase', orderIndex: 1 },
                  ],
                },
              ],
              savedAnswers: {},
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }

      if (url.includes('/analytics/admin/overview')) {
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              totalUsers: 12,
              dailyActiveLearners: 8,
              quizzesCompleted: 45,
              publishedQuizzes: 5,
              liveRoomsToday: 2,
              activeLiveRooms: 1,
              openReports: 1,
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }

      if (url.includes('/users/username-availability')) {
        const parsed = new URL(url, 'http://localhost');
        const requested = (parsed.searchParams.get('username') ?? '').toLowerCase();
        const taken = requested === 'taken_handle';
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              requested,
              normalized: requested,
              valid: true,
              available: !taken,
              isCurrent: false,
              reason: taken ? 'This username is already taken' : undefined,
              suggestions: taken ? ['alex_rivera_dev', 'alex_in_01'] : [],
              algorithm: 'PrefixTrie+HashSet+BatchBTreeLookup',
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }

      if (url.includes('/users/me/profile')) {
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              id: 'u1',
              email: 'alex@quizpulse.dev',
              username: 'alex_rivera_dev',
              displayName: 'Alex Rivera',
              role: 'STUDENT',
              status: 'ACTIVE',
              avatarUrl: null,
              country: 'India',
              age: 22,
              educationStatus: 'UNDERGRADUATE',
              gender: 'MALE',
              quote: 'Keep shipping and learning.',
              bio: null,
              totalXp: 250,
              level: 2,
              preferences: { theme: 'dark', soundFx: true, emailOptIn: true },
              createdAt: new Date().toISOString(),
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }

      if (url.includes('/notifications')) {
        return new Response(
          JSON.stringify({ success: true, data: { items: [], unreadCount: 0 } }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }

      return new Response(JSON.stringify({ success: true, data: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });
  });

  it('renders PUB-01 LandingPage with 6-box PIN validation and interactive preview', async () => {
    const user = userEvent.setup();
    renderWithRouter('/');

    expect(screen.getByText(/Interactive & Live Quizzes/i)).toBeInTheDocument();
    const firstDigit = screen.getByLabelText('PIN digit 1');
    await user.type(firstDigit, '12');
    await user.click(screen.getByRole('button', { name: /Join Live Room/i }));

    expect(screen.getByText(/6-digit code/i)).toBeInTheDocument();

    // Switch role perspective tab
    await user.click(screen.getByRole('tab', { name: /For Instructors/i }));
    expect(screen.getByText(/Deep-clone bank questions across cohorts/i)).toBeInTheDocument();

    // Interact with live Raft preview question
    await user.click(screen.getByRole('button', { name: /Candidate \(starts election\)/i }));
    expect(screen.getByText(/increments its term and requests quorum votes/i)).toBeInTheDocument();
  });

  it('validates LoginPage fields with Zod before calling API', async () => {
    const user = userEvent.setup();
    renderWithRouter('/login');

    await user.click(screen.getByRole('button', { name: /Sign In/i }));
    expect(screen.getByText(/Email or username is required/i)).toBeInTheDocument();
    expect(screen.getByText(/Password is required/i)).toBeInTheDocument();
  });

  it('renders STU-01 StudentDashboard with live XP, streak, and accuracy cards', async () => {
    useAuthStore.getState().setSession('fake-jwt-token', {
      id: 'u1',
      email: 'alex@quizpulse.dev',
      username: 'alex',
      displayName: 'Alex Rivera',
      role: 'STUDENT',
      status: 'ACTIVE',
      avatarUrl: null,
      country: null,
      age: null,
      educationStatus: null,
      gender: null,
      quote: null,
      bio: null,
      totalXp: 250,
      level: 2,
      preferences: {},
      createdAt: new Date().toISOString(),
    });

    renderWithRouter('/admin'); // Role guard redirects STUDENT to /dashboard
    expect(await screen.findByText(/Welcome back, Alex Rivera/i)).toBeInTheDocument();
    expect(await screen.findByText(/4-Day Streak/i)).toBeInTheDocument();
    expect(await screen.findByText('85%')).toBeInTheDocument();
  });

  it('renders STU-03 SelfPacedPlayer distraction-free arena and answer selection', async () => {
    const user = userEvent.setup();
    useAuthStore.getState().setSession('fake-jwt-token', {
      id: 'u1',
      email: 'alex@quizpulse.dev',
      username: 'alex',
      displayName: 'Alex Rivera',
      role: 'STUDENT',
      status: 'ACTIVE',
      avatarUrl: null,
      country: null,
      age: null,
      educationStatus: null,
      gender: null,
      quote: null,
      bio: null,
      totalXp: 250,
      level: 2,
      preferences: {},
      createdAt: new Date().toISOString(),
    });

    renderWithRouter('/play/att-1');
    expect(await screen.findByText(/Which queue runs first in Node.js\?/i)).toBeInTheDocument();
    const opt = screen.getByRole('radio', { name: /process\.nextTick/i });
    await user.click(opt);
    expect(opt).toHaveAttribute('aria-checked', 'true');
  });

  it('renders ADM-01 AdminConsole with live KPI bento row and audit log ledger', async () => {
    useAuthStore.getState().setSession('admin-jwt-token', {
      id: 'a1',
      email: 'admin@quizpulse.dev',
      username: 'admin',
      displayName: 'Platform Admin',
      role: 'ADMIN',
      status: 'ACTIVE',
      avatarUrl: null,
      country: null,
      age: null,
      educationStatus: null,
      gender: null,
      quote: null,
      bio: null,
      totalXp: 0,
      level: 1,
      preferences: {},
      createdAt: new Date().toISOString(),
    });

    renderWithRouter('/admin');
    expect(await screen.findByText(/Platform Moderation & Live Analytics/i)).toBeInTheDocument();
    expect(await screen.findByText('45')).toBeInTheDocument();
    expect(screen.getByText(/Immutable Ledger/i)).toBeInTheDocument();
  });

  it('supports extended profile fields, username conflict suggestions, and light/dark theme toggle', async () => {
    const user = userEvent.setup();
    useAuthStore.getState().setSession('fake-jwt-token', {
      id: 'u1',
      email: 'alex@quizpulse.dev',
      username: 'alex',
      displayName: 'Alex Rivera',
      role: 'STUDENT',
      status: 'ACTIVE',
      avatarUrl: null,
      country: 'India',
      age: 22,
      educationStatus: 'UNDERGRADUATE',
      gender: 'MALE',
      quote: 'Stay curious.',
      bio: null,
      totalXp: 250,
      level: 2,
      preferences: { theme: 'light' },
      createdAt: new Date().toISOString(),
    });

    renderWithRouter('/profile');
    expect(await screen.findByLabelText('Full Name')).toHaveValue('Alex Rivera');
    expect(screen.getByLabelText('Country')).toHaveValue('India');
    expect(screen.getByLabelText('Age')).toHaveValue(22);
    expect(screen.getByLabelText('Education Status')).toHaveValue('UNDERGRADUATE');
    expect(screen.getByLabelText('Gender')).toHaveValue('MALE');
    expect(screen.getByLabelText('Personal Quote / Motto')).toHaveValue('Stay curious.');

    const usernameInput = screen.getByLabelText('Unique Username');
    await user.clear(usernameInput);
    await user.type(usernameInput, 'taken_handle');

    expect(await screen.findByText(/This username is already taken/i)).toBeInTheDocument();
    const suggestionBtn = await screen.findByRole('button', { name: '@alex_rivera_dev' });
    await user.click(suggestionBtn);
    expect(usernameInput).toHaveValue('alex_rivera_dev');

    // Toggle dark mode via Appearance selector
    await user.click(screen.getByRole('button', { name: 'Dark' }));
    expect(document.documentElement.classList.contains('dark')).toBe(true);

    await user.click(screen.getByRole('button', { name: 'Light' }));
    expect(document.documentElement.classList.contains('dark')).toBe(false);
  });
});
