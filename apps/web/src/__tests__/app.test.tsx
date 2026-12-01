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

describe('QuizPulse Web Foundation & Auth Routing', () => {
  beforeEach(() => {
    useAuthStore.getState().clearSession();
    vi.restoreAllMocks();
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ success: true, data: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
  });

  it('validates 6-digit PIN on LandingPage before joining live room', async () => {
    const user = userEvent.setup();
    renderWithRouter('/');

    expect(screen.getByText(/Interactive & Live Quizzes/i)).toBeInTheDocument();

    const pinInput = screen.getByLabelText(/Room PIN Code/i);
    await user.type(pinInput, '123');
    await user.click(screen.getByRole('button', { name: /Join Live Room/i }));

    expect(screen.getByText(/6-digit code/i)).toBeInTheDocument();
  });

  it('validates LoginPage fields with Zod before calling API', async () => {
    const user = userEvent.setup();
    renderWithRouter('/login');

    await user.click(screen.getByRole('button', { name: /Sign In/i }));
    expect(screen.getByText(/Email or username is required/i)).toBeInTheDocument();
    expect(screen.getByText(/Password is required/i)).toBeInTheDocument();
  });

  it('redirects STUDENT away from /admin and renders Student Dashboard when authenticated', () => {
    useAuthStore.getState().setSession('fake-jwt-token', {
      id: 'u1',
      email: 'alex@quizpulse.dev',
      username: 'alex',
      displayName: 'Alex Rivera',
      role: 'STUDENT',
      status: 'ACTIVE',
      avatarUrl: null,
      bio: null,
      totalXp: 250,
      level: 2,
      preferences: {},
      createdAt: new Date().toISOString(),
    });

    renderWithRouter('/admin');
    expect(screen.getByRole('heading', { name: /Student Dashboard/i })).toBeInTheDocument();
    expect(screen.getByText(/Level 2 · 250 XP/i)).toBeInTheDocument();
  });
});
