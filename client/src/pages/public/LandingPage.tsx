import { useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  Flame,
  Gauge,
  Radio,
  Rocket,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Wifi,
  Zap,
} from 'lucide-react';
import { pinCodeSchema, type QuizSummaryDto } from '@quizpulse/shared';
import { QuizCard } from '@/components/quiz/QuizCard';
import { Alert } from '@/components/ui/Alert';
import { CardGridSkeleton, EmptyState, ErrorState } from '@/components/ui/StateBoundary';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { ApiClientError, apiFetch } from '@/lib/api';
import { useAuthStore } from '@/store/auth.store';

interface CategoryItem {
  id: string;
  name: string;
  slug: string;
}

interface ActiveLiveSession {
  id: string;
  pinCode: string;
  quizTitle: string;
  participantCount: number;
  status: string;
}

export function LandingPage() {
  const navigate = useNavigate();
  const { user } = useAuthStore();
  const [pinDigits, setPinDigits] = useState<string[]>(['', '', '', '', '', '']);
  const [pinError, setPinError] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<string>('');
  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);

  const categoriesQuery = useQuery({
    queryKey: ['categories'],
    queryFn: () => apiFetch<CategoryItem[]>('/categories'),
    retry: false,
  });

  const quizzesQuery = useQuery({
    queryKey: ['quizzes', 'landing', selectedCategory],
    queryFn: () => {
      const params = new URLSearchParams({ limit: '6', sort: 'popular' });
      if (selectedCategory) params.set('category', selectedCategory);
      return apiFetch<QuizSummaryDto[]>(`/quizzes?${params.toString()}`);
    },
    retry: false,
  });

  const activeRoomsQuery = useQuery({
    queryKey: ['sessions', 'active'],
    queryFn: () => apiFetch<ActiveLiveSession[]>('/sessions/active'),
    retry: false,
  });

  const startAttemptMutation = useMutation({
    mutationFn: (quizId: string) =>
      apiFetch<{ id: string }>(`/quizzes/${quizId}/attempts`, { method: 'POST' }),
    onSuccess: (attempt) => navigate(`/play/${attempt.id}`),
  });

  const hostSessionMutation = useMutation({
    mutationFn: (quizId: string) =>
      apiFetch<{ pinCode: string }>('/sessions', {
        method: 'POST',
        body: JSON.stringify({ quizId }),
      }),
    onSuccess: (session) => navigate(`/live/${session.pinCode}`),
  });

  const fullPin = pinDigits.join('');

  function handleDigitChange(index: number, value: string) {
    const clean = value.replace(/\D/g, '');
    if (!clean) {
      const next = [...pinDigits];
      next[index] = '';
      setPinDigits(next);
      return;
    }
    const next = [...pinDigits];
    for (let offset = 0; offset < clean.length && index + offset < 6; offset++) {
      next[index + offset] = clean[offset]!;
    }
    setPinDigits(next);
    setPinError(null);
    const nextFocus = Math.min(5, index + clean.length);
    inputRefs.current[nextFocus]?.focus();
  }

  function handleDigitKeyDown(index: number, e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Backspace' && !pinDigits[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
    }
  }

  function handlePinSubmit(e: React.FormEvent) {
    e.preventDefault();
    const parsed = pinCodeSchema.safeParse(fullPin);
    if (!parsed.success) {
      setPinError(parsed.error.issues[0]?.message ?? 'Enter a valid 6-digit PIN');
      return;
    }
    setPinError(null);
    navigate(`/join?pin=${parsed.data}`);
  }

  function handleStartSolo(quizId: string) {
    if (!user) {
      navigate('/login');
      return;
    }
    startAttemptMutation.mutate(quizId);
  }

  function handleHostLive(quizId: string) {
    if (!user) {
      navigate('/login');
      return;
    }
    hostSessionMutation.mutate(quizId);
  }

  const dashboardPath =
    user?.role === 'ADMIN'
      ? '/admin'
      : user?.role === 'INSTRUCTOR'
        ? '/instructor'
        : '/dashboard';

  const canHost = user?.role === 'INSTRUCTOR' || user?.role === 'ADMIN';

  return (
    <div className="flex min-h-screen flex-col bg-surface font-body text-on-surface antialiased">
      {/* Frosted Fixed Header matching PUB-01 */}
      <header className="fixed top-0 z-50 w-full bg-surface/85 shadow-[0_1px_8px_rgba(0,0,0,0.04)] backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-6 lg:px-12">
          <Link to="/" className="flex shrink-0 items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-on-primary shadow-sm">
              <Zap className="h-5 w-5" />
            </div>
            <span className="font-headline text-xl font-extrabold tracking-tight text-on-surface">
              QuizPulse
            </span>
          </Link>

          <nav className="hidden items-center gap-7 xl:flex">
            <Link to="/explore" className="text-sm font-semibold text-primary transition-colors">
              Explore Quizzes
            </Link>
            <Link
              to="/join"
              className="text-sm font-medium text-on-surface-variant transition-colors hover:text-on-surface"
            >
              Live Arenas
            </Link>
            <Link
              to="/leaderboards"
              className="text-sm font-medium text-on-surface-variant transition-colors hover:text-on-surface"
            >
              Leaderboards
            </Link>
            <Link
              to={canHost ? '/instructor/quizzes' : '/register'}
              className="text-sm font-medium text-on-surface-variant transition-colors hover:text-on-surface"
            >
              Host a Quiz
            </Link>
          </nav>

          <div className="flex shrink-0 items-center gap-3">
            <ThemeToggle />

            <Link
              to="/join"
              className="inline-flex items-center gap-2 rounded-full bg-surface-container px-3.5 py-1.5 text-xs font-semibold text-secondary transition-colors hover:bg-surface-container-high"
            >
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-secondary-container opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-secondary" />
              </span>
              <span className="font-label uppercase tracking-wide">Join Live PIN</span>
            </Link>

            {user ? (
              <Link
                to={dashboardPath}
                className="inline-flex items-center justify-center rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-on-primary shadow-sm transition-colors hover:bg-primary-container"
              >
                Open Dashboard
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className="hidden px-3 py-1.5 text-sm font-medium text-on-surface-variant transition-colors hover:text-on-surface sm:inline-flex"
                >
                  Sign In
                </Link>
                <Link
                  to="/register"
                  className="inline-flex items-center justify-center rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-on-primary shadow-sm transition-colors hover:bg-primary-container"
                >
                  Get Started Free
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="w-full flex-1 bg-surface pt-16">
        {/* Hero with Subtle Ambient Top Glow */}
        <div className="relative w-full overflow-hidden">
          <div className="pointer-events-none absolute -top-40 left-1/2 -z-10 h-[350px] w-[900px] -translate-x-1/2 bg-gradient-to-b from-primary-fixed/60 via-secondary-fixed/40 to-transparent blur-3xl" />

          <section className="mx-auto flex w-full max-w-7xl flex-col items-center px-6 pb-16 pt-10 text-center lg:px-12">
            <div className="mb-8 inline-flex items-center gap-2.5 rounded-full bg-surface-container px-4 py-1.5 shadow-sm">
              <span className="relative flex h-2.5 w-2.5 shrink-0">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-secondary-container opacity-75" />
                <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-secondary" />
              </span>
              <span className="text-xs font-semibold tracking-tight text-on-surface md:text-sm">
                Real-Time Competitive Learning Platform
              </span>
              <span className="text-xs font-bold text-outline-variant">•</span>
              <span className="flex items-center gap-1 text-xs font-semibold text-secondary md:text-sm">
                <Zap className="h-3.5 w-3.5" />
                Server-Authoritative Engine
              </span>
            </div>

            <h1 className="max-w-5xl font-headline text-4xl font-extrabold leading-[1.08] tracking-tight text-on-surface sm:text-6xl lg:text-7xl">
              Master Any Topic Through <br className="hidden sm:inline" />
              <span className="bg-gradient-to-r from-primary via-primary-container to-secondary bg-clip-text text-transparent">
                Interactive &amp; Live Quizzes
              </span>
            </h1>

            <p className="mt-6 max-w-2xl text-base leading-relaxed text-on-surface-variant sm:text-lg">
              Challenge classmates, join synchronized live study arenas, or take server-timed solo
              drills with instant analytics, XP streaks, and global leaderboards.
            </p>

            {/* Focal Hero Interaction: 6-Box Segmented Game PIN Quick-Join Card */}
            <div className="mt-10 w-full max-w-xl">
              <form
                onSubmit={handlePinSubmit}
                className="relative flex flex-col items-center overflow-hidden rounded-2xl bg-surface-container-lowest p-6 shadow-xl shadow-primary/5 sm:p-8"
              >
                <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-primary via-secondary to-primary" />

                <div className="mb-6 flex w-full items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <span className="relative flex h-3 w-3">
                      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-secondary-container opacity-75" />
                      <span className="relative inline-flex h-3 w-3 rounded-full bg-secondary" />
                    </span>
                    <span className="font-headline text-base font-bold text-on-surface">
                      Join Live Game Room
                    </span>
                  </div>
                  <span className="flex items-center gap-1 rounded-md bg-surface-container px-2.5 py-1 text-xs font-semibold text-secondary">
                    <Wifi className="h-3.5 w-3.5" /> Quick Sync
                  </span>
                </div>

                {/* 6 Segmented Numeric Boxes matching PUB-01 */}
                <div
                  className="mb-5 flex w-full items-center justify-center gap-2 sm:gap-3"
                  role="group"
                  aria-label="Room PIN Code"
                >
                  {pinDigits.map((digit, idx) => (
                    <div key={idx} className="flex items-center gap-2 sm:gap-3">
                      {idx === 3 && (
                        <span className="select-none text-xl font-bold text-outline-variant">-</span>
                      )}
                      <input
                        ref={(el) => {
                          inputRefs.current[idx] = el;
                        }}
                        aria-label={`PIN digit ${idx + 1}`}
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        value={digit}
                        placeholder="0"
                        onChange={(e) => handleDigitChange(idx, e.target.value)}
                        onKeyDown={(e) => handleDigitKeyDown(idx, e)}
                        className="h-14 w-11 rounded-xl bg-surface-container-low text-center font-mono text-2xl font-extrabold text-on-surface shadow-sm transition-all placeholder:text-outline-variant focus:bg-surface-container-lowest focus:outline-none focus:ring-2 focus:ring-secondary sm:h-16 sm:w-14 sm:text-3xl"
                      />
                    </div>
                  ))}
                </div>

                {pinError && (
                  <Alert variant="error" className="mb-4 w-full text-left">
                    {pinError}
                  </Alert>
                )}

                <button
                  type="submit"
                  className="group flex w-full cursor-pointer items-center justify-center gap-2.5 rounded-xl bg-secondary px-6 py-3.5 font-headline text-base font-bold text-on-secondary shadow-lg shadow-secondary/20 transition-all hover:bg-on-secondary-container active:scale-[0.99]"
                >
                  <Rocket className="h-5 w-5 transition-transform group-hover:scale-110" />
                  <span>Join Live Room</span>
                  {fullPin.length === 6 && (
                    <span className="ml-1 rounded bg-surface-container-lowest/20 px-2 py-0.5 font-mono text-xs tracking-wider">
                      #{fullPin.slice(0, 3)}-{fullPin.slice(3)}
                    </span>
                  )}
                </button>

                <p className="mt-3.5 flex items-center gap-1.5 text-xs text-on-surface-variant">
                  <ShieldCheck className="h-4 w-4 text-secondary" />
                  No account required for guest players • Enter host 6-digit PIN to compete
                </p>
              </form>
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-center gap-6 text-sm">
              <Link
                to={canHost ? '/instructor/quizzes' : '/register'}
                className="flex items-center gap-1.5 font-semibold text-primary transition-colors hover:text-on-primary-fixed-variant"
              >
                <span>Host a classroom quiz</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
              <span className="text-outline-variant">•</span>
              <a
                href="#trending-quizzes"
                className="flex items-center gap-1.5 font-medium text-on-surface-variant transition-colors hover:text-on-surface"
              >
                <BookOpen className="h-4 w-4" />
                <span>Browse public academic quizzes</span>
              </a>
            </div>

            {/* Trust / System Architecture Metrics Bar */}
            <div className="mt-14 grid w-full max-w-4xl grid-cols-1 gap-6 rounded-2xl bg-surface-container-low/70 p-6 shadow-sm sm:grid-cols-3">
              <div className="flex flex-col items-center">
                <div className="flex items-center gap-1 font-headline text-2xl font-extrabold text-on-surface lg:text-3xl">
                  <span>100%</span>
                  <TrendingUp className="h-5 w-5 text-secondary" />
                </div>
                <span className="mt-1 text-xs font-medium text-on-surface-variant">
                  Server-Authoritative Scoring
                </span>
              </div>
              <div className="flex flex-col items-center">
                <div className="flex items-center gap-1 font-headline text-2xl font-extrabold text-on-surface lg:text-3xl">
                  <span>3 Modes</span>
                  <Sparkles className="h-5 w-5 text-primary" />
                </div>
                <span className="mt-1 text-xs font-medium text-on-surface-variant">
                  MCQ · True/False · Multi-Select
                </span>
              </div>
              <div className="flex flex-col items-center">
                <div className="flex items-center gap-1 font-headline text-2xl font-extrabold text-on-surface lg:text-3xl">
                  <span className="font-mono text-secondary">Socket.IO</span>
                  <Gauge className="h-5 w-5 text-secondary" />
                </div>
                <span className="mt-1 text-xs font-medium text-on-surface-variant">
                  Real-Time Multiplayer &amp; Recovery
                </span>
              </div>
            </div>
          </section>
        </div>

        {/* Live Pulse Ticker Banner */}
        <div className="w-full overflow-hidden bg-surface-container-high py-2.5 shadow-inner">
          <div className="mx-auto flex max-w-7xl items-center gap-4 px-6 text-xs font-medium text-on-surface lg:px-12">
            <div className="flex shrink-0 items-center gap-2 rounded-full bg-error-container px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-on-error-container">
              <span className="h-2 w-2 animate-ping rounded-full bg-error" />
              Live Arenas
            </div>
            <div className="flex items-center gap-6 overflow-x-auto whitespace-nowrap text-on-surface-variant">
              {activeRoomsQuery.data && activeRoomsQuery.data.length > 0 ? (
                activeRoomsQuery.data.map((room) => (
                  <Link
                    key={room.id}
                    to={`/join?pin=${room.pinCode}`}
                    className="flex items-center gap-2 hover:text-primary"
                  >
                    <span className="font-bold text-error">●</span>
                    <strong className="text-on-surface">{room.quizTitle}</strong>
                    <span className="rounded bg-surface-container px-2 py-0.5 font-mono text-[11px] text-secondary">
                      PIN {room.pinCode} · {room.participantCount} players
                    </span>
                  </Link>
                ))
              ) : (
                <span>
                  No live rooms running right now — instructors can launch a 6-digit PIN room from any
                  published quiz!
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Featured Quiz Arena Grid */}
        <section id="trending-quizzes" className="mx-auto w-full max-w-7xl px-6 py-20 lg:px-12">
          <div className="mb-10 flex flex-col justify-between gap-6 md:flex-row md:items-end">
            <div>
              <div className="mb-2 flex items-center gap-2 font-headline text-xs font-bold uppercase tracking-widest text-secondary">
                <Flame className="h-4 w-4" />
                Scholar Arena Decks
              </div>
              <h2 className="font-headline text-3xl font-extrabold tracking-tight text-on-surface sm:text-4xl">
                Explore Published Quizzes
              </h2>
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto pb-2 md:pb-0">
              <button
                type="button"
                onClick={() => setSelectedCategory('')}
                className={`shrink-0 cursor-pointer rounded-xl px-4 py-2 text-xs font-bold transition-all ${
                  selectedCategory === ''
                    ? 'bg-primary text-on-primary shadow-sm'
                    : 'bg-surface-container text-on-surface-variant hover:bg-surface-container-high'
                }`}
              >
                All
              </button>
              {categoriesQuery.data?.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategory(cat.slug)}
                  className={`shrink-0 cursor-pointer rounded-xl px-4 py-2 text-xs font-semibold transition-all ${
                    selectedCategory === cat.slug
                      ? 'bg-primary font-bold text-on-primary shadow-sm'
                      : 'bg-surface-container text-on-surface-variant hover:bg-surface-container-high'
                  }`}
                >
                  {cat.name}
                </button>
              ))}
            </div>
          </div>

          {quizzesQuery.isLoading ? (
            <CardGridSkeleton count={3} />
          ) : quizzesQuery.isError ? (
            <ErrorState
              message={
                quizzesQuery.error instanceof ApiClientError
                  ? quizzesQuery.error.message
                  : 'Could not load public quizzes.'
              }
              onRetry={() => void quizzesQuery.refetch()}
            />
          ) : !quizzesQuery.data || quizzesQuery.data.length === 0 ? (
            <EmptyState
              title="No published quizzes yet"
              description="Sign in as an Instructor to create and publish the first QuizPulse quiz deck."
              actionLabel={canHost ? 'Go to Instructor Studio' : 'Register as Instructor'}
              onAction={() => navigate(canHost ? '/instructor/quizzes' : '/register')}
            />
          ) : (
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
              {quizzesQuery.data.map((quiz) => (
                <QuizCard
                  key={quiz.id}
                  quiz={quiz}
                  canHost={canHost}
                  onStartSolo={handleStartSolo}
                  onHostLive={handleHostLive}
                  busy={startAttemptMutation.isPending || hostSessionMutation.isPending}
                />
              ))}
            </div>
          )}
        </section>

        {/* Feature Pillars matching PUB-01 */}
        <section className="w-full bg-surface-container-low py-20">
          <div className="mx-auto max-w-7xl px-6 lg:px-12">
            <div className="mx-auto mb-14 max-w-2xl text-center">
              <span className="font-headline text-xs font-bold uppercase tracking-widest text-primary">
                Built For High-Velocity Mastery
              </span>
              <h2 className="mt-2 font-headline text-3xl font-extrabold tracking-tight text-on-surface sm:text-4xl">
                Why Students &amp; Educators Choose QuizPulse
              </h2>
            </div>

            <div className="grid grid-cols-1 gap-8 md:grid-cols-3">
              <div className="flex flex-col justify-between rounded-2xl bg-surface-container-lowest p-8 shadow-sm">
                <div>
                  <div className="mb-6 flex h-12 w-12 items-center justify-center rounded-xl bg-secondary-fixed text-on-secondary-fixed">
                    <Radio className="h-6 w-6" />
                  </div>
                  <h3 className="font-headline text-xl font-bold text-on-surface">
                    Instant Real-Time Multiplayer Sync
                  </h3>
                  <p className="mt-3 text-sm leading-relaxed text-on-surface-variant">
                    6-digit PIN lobbies, synchronized server timers, speed + streak multipliers,
                    duplicate submission guards, and seamless reconnect recovery.
                  </p>
                </div>
              </div>

              <div className="flex flex-col justify-between rounded-2xl bg-surface-container-lowest p-8 shadow-sm">
                <div>
                  <div className="mb-6 flex h-12 w-12 items-center justify-center rounded-xl bg-primary-fixed text-on-primary-fixed">
                    <ShieldCheck className="h-6 w-6" />
                  </div>
                  <h3 className="font-headline text-xl font-bold text-on-surface">
                    Cheat-Resistant Self-Paced Engine
                  </h3>
                  <p className="mt-3 text-sm leading-relaxed text-on-surface-variant">
                    Answer keys never leave the server prior to submission. Refresh recovery resumes
                    your exact question sequence and remaining server deadline.
                  </p>
                </div>
              </div>

              <div className="flex flex-col justify-between rounded-2xl bg-surface-container-lowest p-8 shadow-sm">
                <div>
                  <div className="mb-6 flex h-12 w-12 items-center justify-center rounded-xl bg-tertiary-fixed text-on-tertiary-fixed">
                    <BarChart3 className="h-6 w-6" />
                  </div>
                  <h3 className="font-headline text-xl font-bold text-on-surface">
                    Transactional XP &amp; Deep Analytics
                  </h3>
                  <p className="mt-3 text-sm leading-relaxed text-on-surface-variant">
                    Immutable XP ledger, achievement badges, daily streaks, question difficulty
                    diagnostics, and full admin moderation audit trails.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Bottom Gradient CTA */}
        <section className="mx-auto w-full max-w-7xl px-6 py-16 lg:px-12">
          <div className="relative flex flex-col items-center justify-between gap-8 overflow-hidden rounded-3xl bg-gradient-to-br from-primary via-primary-container to-secondary p-8 text-on-primary shadow-2xl sm:p-14 lg:flex-row">
            <div className="max-w-2xl text-center lg:text-left">
              <h2 className="font-headline text-3xl font-extrabold tracking-tight sm:text-4xl">
                Ready to energize your classroom or study group?
              </h2>
              <p className="mt-3 text-base text-primary-fixed">
                Build a quiz in minutes or jump straight into a live arena with a 6-digit PIN.
              </p>
            </div>
            <div className="flex w-full shrink-0 flex-col items-center gap-4 sm:flex-row lg:w-auto">
              <Link
                to={canHost ? '/instructor/quizzes' : '/register'}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-surface-container-lowest px-8 py-4 font-headline font-bold text-primary shadow-lg transition-transform hover:bg-surface active:scale-95 sm:w-auto"
              >
                Create Free Quiz
              </Link>
              <Link
                to="/join"
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-secondary px-8 py-4 font-headline font-bold text-on-secondary shadow-lg transition-transform hover:bg-on-secondary-container active:scale-95 sm:w-auto"
              >
                Join with PIN
              </Link>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
