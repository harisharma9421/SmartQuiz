import { useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  Award,
  BarChart3,
  BookOpen,
  CheckCircle2,
  Clock,
  Compass,
  Flame,
  Layers,
  Lock,
  Play,
  Radio,
  Rocket,
  ShieldCheck,
  Sparkles,
  Terminal,
  Trophy,
  Users,
  Wifi,
  Zap,
} from 'lucide-react';
import { SpotlightCard } from '@/components/ui/SpotlightCard';
import { pinCodeSchema, type QuizSummaryDto } from '@quizpulse/shared';
import { QuizCard } from '@/components/quiz/QuizCard';
import { Alert } from '@/components/ui/Alert';
import { CardGridSkeleton, EmptyState, ErrorState } from '@/components/ui/StateBoundary';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { TypewriterText } from '@/components/ui/TypewriterText';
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

type RolePerspective = 'student' | 'instructor' | 'arena';

const HERO_TYPING_PHRASES = [
  'Live 6-Digit PIN Arenas',
  'Timed Self-Paced Mastery',
  'Cheat-Proof Server Scoring',
  'Real-Time XP & Leaderboards',
] as const;

const PERSPECTIVES: Record<
  RolePerspective,
  {
    label: string;
    eyebrow: string;
    summary: string;
    highlights: string[];
  }
> = {
  student: {
    label: 'For Students',
    eyebrow: 'Distraction-free timed focus',
    summary: 'Practice with persisted server timers, refresh recovery, and instant explanation reviews after submission.',
    highlights: [
      'Question snapshots never expose answer keys pre-submit',
      'Earn deterministic XP, streak multipliers, and achievement badges',
    ],
  },
  instructor: {
    label: 'For Instructors',
    eyebrow: 'Modular studio & question bank',
    summary: 'Author MCQ, True/False, and Multi-Select decks, clone reusable bank items, and track per-question accuracy.',
    highlights: [
      'Deep-clone bank questions across cohorts without drift',
      'Inspect item miss-rates, score spreads, and completions',
    ],
  },
  arena: {
    label: 'Live Arena',
    eyebrow: 'Synchronized Socket.IO rounds',
    summary: 'Launch a 6-digit PIN lobby where students join in seconds and compete against shared server countdowns.',
    highlights: [
      'Speed + streak scoring rewards both accuracy and agility',
      'Automatic room:sync recovers state on mid-quiz reconnects',
    ],
  },
};

const DEMO_OPTIONS = [
  { id: 'candidate', shape: '▲', label: 'Candidate (starts election)', correct: true, pts: '+142 pts' },
  { id: 'observer', shape: '◆', label: 'Permanent Read-Only', correct: false, pts: '0 pts' },
  { id: 'leader', shape: '●', label: 'Instant Leader', correct: false, pts: '0 pts' },
  { id: 'standby', shape: '■', label: 'Cold Standby', correct: false, pts: '0 pts' },
] as const;

export function LandingPage() {
  const navigate = useNavigate();
  const { user } = useAuthStore();
  const [pinDigits, setPinDigits] = useState<string[]>(['', '', '', '', '', '']);
  const [pinError, setPinError] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<string>('');
  const [perspective, setPerspective] = useState<RolePerspective>('student');
  const [demoChoice, setDemoChoice] = useState<string | null>(null);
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
  const activePerspective = PERSPECTIVES[perspective];

  return (
    <div className="flex min-h-screen flex-col bg-surface font-body text-on-surface antialiased">
      {/* Sticky Architectural Top Navigation */}
      <header className="sticky top-0 z-50 border-b border-outline-variant/40 bg-surface/85 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-6 lg:px-10">
          <Link to="/" className="flex shrink-0 items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-on-primary shadow-sm">
              <Zap className="h-5 w-5" />
            </div>
            <span className="font-headline text-xl font-bold tracking-tight text-on-surface">
              QuizPulse
            </span>
          </Link>

          <nav className="hidden items-center gap-7 lg:flex" aria-label="Primary navigation">
            <Link
              to="/explore"
              className="text-sm font-medium text-on-surface-variant transition-colors hover:text-primary"
            >
              Explore Quizzes
            </Link>
            <Link
              to="/join"
              className="text-sm font-medium text-on-surface-variant transition-colors hover:text-primary"
            >
              Live Arenas
            </Link>
            <Link
              to="/leaderboards"
              className="text-sm font-medium text-on-surface-variant transition-colors hover:text-primary"
            >
              Leaderboards
            </Link>
            <a
              href="#architecture"
              className="text-sm font-medium text-on-surface-variant transition-colors hover:text-primary"
            >
              Platform
            </a>
          </nav>

          <div className="flex shrink-0 items-center gap-2.5">
            <ThemeToggle />

            <Link
              to="/join"
              className="hidden items-center gap-2 rounded-xl border border-outline-variant/70 bg-surface-container-lowest px-3 py-2 text-xs font-semibold text-on-surface transition-colors hover:border-secondary hover:text-secondary sm:inline-flex"
            >
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-secondary-container opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-secondary" />
              </span>
              <span className="font-mono uppercase tracking-wider">Join PIN</span>
            </Link>

            {user ? (
              <Link
                to={dashboardPath}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-on-primary shadow-sm transition-colors hover:bg-primary-container"
              >
                <span>Open Dashboard</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className="hidden rounded-xl px-3.5 py-2 text-sm font-semibold text-on-surface-variant transition-colors hover:bg-surface-container hover:text-on-surface sm:inline-flex"
                >
                  Sign In
                </Link>
                <Link
                  to="/register"
                  className="inline-flex items-center justify-center rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-on-primary shadow-sm transition-colors hover:bg-primary-container"
                >
                  Get Started
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="w-full flex-1">
        {/* Spacious Uncluttered Above-the-Fold Hero */}
        <section className="relative overflow-hidden border-b border-outline-variant/40">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-[0.35] dark:opacity-[0.18]"
            style={{
              backgroundImage:
                'radial-gradient(circle at 1px 1px, rgb(var(--qp-outline-variant)) 1px, transparent 0)',
              backgroundSize: '28px 28px',
            }}
          />

          <div className="relative mx-auto grid max-w-7xl grid-cols-1 items-center gap-12 px-6 py-16 sm:py-20 lg:grid-cols-12 lg:gap-14 lg:px-10 lg:py-24">
            {/* Left Column: Focused Narrative + Typing Animation */}
            <div className="space-y-8 lg:col-span-6">
              <div className="inline-flex items-center gap-2 rounded-full border border-outline-variant/60 bg-surface-container-lowest/90 px-3.5 py-1.5 shadow-sm">
                <span className="h-2 w-2 rounded-full bg-secondary" />
                <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
                  Competitive Learning &amp; Live Arenas
                </span>
              </div>

              <div className="space-y-4">
                <h1 className="font-headline text-4xl font-bold leading-[1.08] text-on-surface sm:text-5xl xl:text-[3.4rem]">
                  Master Any Topic Through{' '}
                  <span className="text-primary">Interactive &amp; Live Quizzes</span>
                </h1>

                {/* Smooth Professional Typewriter Line */}
                <div className="flex min-h-[2rem] flex-wrap items-center gap-2 font-headline text-lg font-semibold text-on-surface-variant sm:text-xl">
                  <span>Built for</span>
                  <TypewriterText
                    phrases={HERO_TYPING_PHRASES}
                    className="font-semibold text-secondary"
                  />
                </div>

                <p className="max-w-lg text-base leading-relaxed text-on-surface-variant">
                  Server-timed practice, real-time classroom PIN battles, and transparent XP
                  analytics—all in one workspace.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-4 pt-1">
                <Link
                  to={user ? dashboardPath : '/register'}
                  className="inline-flex items-center gap-2 rounded-xl bg-primary px-6 py-3.5 font-headline text-sm font-bold text-on-primary shadow-md shadow-primary/15 transition-all hover:bg-primary-container"
                >
                  <span>{user ? 'Go to Workspace' : 'Create Free Account'}</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  to="/explore"
                  className="inline-flex items-center gap-2 rounded-xl border border-outline-variant bg-surface-container-lowest px-5 py-3.5 font-headline text-sm font-bold text-on-surface transition-colors hover:bg-surface-container-low"
                >
                  <Compass className="h-4 w-4 text-secondary" />
                  <span>Browse Quizzes</span>
                </Link>
              </div>
            </div>

            {/* Right Column: Single Clean Hero PIN Entry Card */}
            <div className="lg:col-span-6 lg:pl-4">
              <form
                onSubmit={handlePinSubmit}
                className="relative mx-auto max-w-lg overflow-hidden rounded-2xl border border-outline-variant/70 bg-surface-container-lowest p-7 shadow-xl shadow-primary/5 sm:p-8"
              >
                <div className="mb-6 flex items-center justify-between border-b border-outline-variant/40 pb-4">
                  <div className="flex items-center gap-3">
                    <span className="relative flex h-2.5 w-2.5">
                      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-secondary-container opacity-75" />
                      <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-secondary" />
                    </span>
                    <div>
                      <span className="block font-headline text-base font-bold text-on-surface">
                        Join Live Game Room
                      </span>
                      <span className="block text-xs text-on-surface-variant">
                        Enter a 6-digit instructor PIN
                      </span>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1 rounded-lg bg-surface-container px-2.5 py-1 font-mono text-[11px] font-semibold text-secondary">
                    <Wifi className="h-3.5 w-3.5" />
                    /live sync
                  </span>
                </div>

                <div
                  className="mb-6 flex w-full items-center justify-center gap-2 sm:gap-3"
                  role="group"
                  aria-label="Room PIN Code"
                >
                  {pinDigits.map((digit, idx) => (
                    <div key={idx} className="flex items-center gap-2 sm:gap-3">
                      {idx === 3 && (
                        <span className="select-none font-mono text-xl font-bold text-outline-variant">
                          -
                        </span>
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
                        className="h-14 w-11 rounded-xl border border-outline-variant/70 bg-surface-container-low text-center font-mono text-2xl font-bold text-on-surface shadow-sm transition-all placeholder:text-outline-variant/70 focus:border-secondary focus:bg-surface-container-lowest focus:outline-none focus:ring-2 focus:ring-secondary/30 sm:h-16 sm:w-14 sm:text-3xl"
                      />
                    </div>
                  ))}
                </div>

                {pinError && (
                  <Alert variant="error" className="mb-4 text-left">
                    {pinError}
                  </Alert>
                )}

                <button
                  type="submit"
                  className="group flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-secondary px-6 py-3.5 font-headline text-sm font-bold text-on-secondary shadow-md shadow-secondary/15 transition-all hover:bg-live-hover active:scale-[0.99]"
                >
                  <Rocket className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                  <span>Join Live Room</span>
                  {fullPin.length === 6 && (
                    <span className="ml-1 rounded bg-surface-container-lowest/20 px-2 py-0.5 font-mono text-xs tracking-wider">
                      #{fullPin.slice(0, 3)}-{fullPin.slice(3)}
                    </span>
                  )}
                </button>

                <p className="mt-4 flex items-center justify-center gap-1.5 text-xs text-on-surface-variant">
                  <ShieldCheck className="h-3.5 w-3.5 text-secondary" />
                  No account required for guest players · Reconnect-safe room state
                </p>
              </form>
            </div>
          </div>
        </section>

        {/* Live Rooms Ticker */}
        <div className="w-full border-b border-outline-variant/40 bg-surface-container-low py-3">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-6 text-xs font-medium text-on-surface lg:px-10">
            <div className="qp-scroll-hidden flex min-w-0 items-center gap-3 overflow-x-auto whitespace-nowrap">
              <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-error-container px-2.5 py-1 font-mono text-[10px] font-bold uppercase tracking-wider text-on-error-container">
                <span className="h-1.5 w-1.5 animate-ping rounded-full bg-error" />
                Live Arenas
              </span>
              {activeRoomsQuery.data && activeRoomsQuery.data.length > 0 ? (
                activeRoomsQuery.data.map((room) => (
                  <Link
                    key={room.id}
                    to={`/join?pin=${room.pinCode}`}
                    className="inline-flex items-center gap-2 rounded-lg bg-surface-container-lowest px-2.5 py-1 text-on-surface transition hover:text-primary"
                  >
                    <strong className="font-semibold">{room.quizTitle}</strong>
                    <span className="font-mono text-[11px] text-secondary">
                      PIN {room.pinCode} · {room.participantCount} players
                    </span>
                  </Link>
                ))
              ) : (
                <span className="text-on-surface-variant">
                  No active PIN rooms right now — instructors can launch a live room from any published quiz below.
                </span>
              )}
            </div>

            <Link
              to="/leaderboards"
              className="hidden shrink-0 items-center gap-1.5 font-semibold text-primary hover:underline md:inline-flex"
            >
              <Trophy className="h-3.5 w-3.5 text-tertiary" />
              <span>View Global Rankings</span>
            </Link>
          </div>
        </div>

        {/* Dedicated Spacious Interactive Experience & Role Showcase */}
        <section className="mx-auto w-full max-w-7xl px-6 py-16 lg:px-10">
          <div className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12">
            {/* Role Perspective Switcher */}
            <div className="flex flex-col justify-between rounded-2xl border border-outline-variant/60 bg-surface-container-lowest p-6 shadow-sm lg:col-span-6 sm:p-7">
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-outline-variant/40 pb-4">
                  <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Platform roles">
                    {(['student', 'instructor', 'arena'] as const).map((key) => (
                      <button
                        key={key}
                        type="button"
                        role="tab"
                        aria-selected={perspective === key}
                        onClick={() => setPerspective(key)}
                        className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                          perspective === key
                            ? 'bg-primary-fixed text-on-primary-fixed'
                            : 'text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface'
                        }`}
                      >
                        {PERSPECTIVES[key].label}
                      </button>
                    ))}
                  </div>
                  <span className="font-mono text-[11px] font-medium text-secondary">
                    {activePerspective.eyebrow}
                  </span>
                </div>

                <h2 className="mt-5 font-headline text-2xl font-bold text-on-surface">
                  One workspace, tailored to every role
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-on-surface-variant">
                  {activePerspective.summary}
                </p>
              </div>

              <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
                {activePerspective.highlights.map((item) => (
                  <div
                    key={item}
                    className="flex items-start gap-2 rounded-xl bg-surface-container-low px-3.5 py-3 text-xs font-medium text-on-surface"
                  >
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-secondary" />
                    <span>{item}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Live Sample Question Card */}
            <div className="flex flex-col justify-between rounded-2xl border border-outline-variant/60 bg-surface-container-lowest p-6 shadow-sm lg:col-span-6 sm:p-7">
              <div>
                <div className="mb-4 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="rounded-md bg-primary-fixed px-2.5 py-1 font-mono text-[10px] font-bold uppercase tracking-wider text-on-primary-fixed">
                      Try Interactive Question
                    </span>
                    <span className="text-xs font-medium text-on-surface-variant">
                      Distributed Systems · 100 pts
                    </span>
                  </div>
                  <span className="inline-flex items-center gap-1 font-mono text-xs font-semibold text-tertiary">
                    <Clock className="h-3.5 w-3.5" /> 00:24
                  </span>
                </div>

                <p className="font-headline text-base font-bold text-on-surface">
                  In Raft consensus, what state does a follower enter when its election timer expires?
                </p>

                <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {DEMO_OPTIONS.map((opt) => {
                    const isSelected = demoChoice === opt.id;
                    const revealed = demoChoice !== null;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setDemoChoice(opt.id)}
                        className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-left text-xs font-semibold transition ${
                          revealed && opt.correct
                            ? 'border-emerald-500 bg-emerald-50 text-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-100'
                            : revealed && isSelected && !opt.correct
                              ? 'border-error bg-error-container text-on-error-container'
                              : 'border-outline-variant/60 bg-surface-container-low text-on-surface hover:border-primary/60 hover:bg-surface-container'
                        }`}
                      >
                        <span className="flex items-center gap-2 truncate">
                          <span className="font-mono text-[11px] text-primary">{opt.shape}</span>
                          <span className="truncate">{opt.label}</span>
                        </span>
                        {revealed && (opt.correct || isSelected) && (
                          <span className="ml-2 shrink-0 font-mono text-[10px] font-bold">
                            {opt.pts}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-outline-variant/40 pt-3 text-xs text-on-surface-variant">
                <span>
                  {demoChoice === 'candidate'
                    ? 'Correct — Candidate increments its term and requests quorum votes.'
                    : demoChoice !== null
                      ? 'Not quite — followers transition to Candidate to start a new election.'
                      : 'Click an option to preview QuizPulse live scoring feedback.'}
                </span>
                {demoChoice !== null && (
                  <button
                    type="button"
                    onClick={() => setDemoChoice(null)}
                    className="ml-3 shrink-0 font-semibold text-primary hover:underline"
                  >
                    Reset
                  </button>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* Featured Quiz Arena Catalog */}
        <section id="trending-quizzes" className="mx-auto w-full max-w-7xl px-6 pb-20 pt-4 lg:px-10">
          <div className="mb-10 flex flex-col justify-between gap-6 md:flex-row md:items-end">
            <div>
              <div className="mb-2 flex items-center gap-2 font-mono text-xs font-bold uppercase tracking-widest text-secondary">
                <Flame className="h-4 w-4" />
                Published Quiz Catalog
              </div>
              <h2 className="font-headline text-3xl font-bold text-on-surface sm:text-4xl">
                Explore Curated Decks &amp; Timed Drills
              </h2>
            </div>

            <div className="qp-scroll-hidden flex items-center gap-1.5 overflow-x-auto pb-2 md:pb-0">
              <button
                type="button"
                onClick={() => setSelectedCategory('')}
                className={`shrink-0 cursor-pointer rounded-xl px-4 py-2 text-xs font-bold transition-all ${
                  selectedCategory === ''
                    ? 'bg-primary text-on-primary shadow-sm'
                    : 'border border-outline-variant/60 bg-surface-container-lowest text-on-surface-variant hover:bg-surface-container-low'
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
                      : 'border border-outline-variant/60 bg-surface-container-lowest text-on-surface-variant hover:bg-surface-container-low'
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

        {/* Architectural Bento Showcase */}
        <section
          id="architecture"
          className="border-y border-outline-variant/40 bg-surface-container-low/70 py-16 lg:py-20"
        >
          <div className="mx-auto max-w-7xl px-6 lg:px-10">
            <div className="mb-12 flex flex-col justify-between gap-4 md:flex-row md:items-end">
              <div className="max-w-2xl">
                <span className="font-mono text-xs font-bold uppercase tracking-widest text-primary">
                  System Design Under The Hood
                </span>
                <h2 className="mt-2 font-headline text-3xl font-bold text-on-surface sm:text-4xl">
                  Built for Integrity, Speed, and Scale
                </h2>
              </div>
              <Link
                to="/explore"
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline"
              >
                <span>See live catalog</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>

            <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
              <SpotlightCard className="p-7 shadow-sm md:col-span-2" spotlightColor="rgba(99, 102, 241, 0.2)">
                <div className="flex h-full flex-col justify-between">
                  <div>
                    <div className="mb-3 inline-flex items-center gap-2 rounded-lg bg-primary-fixed px-2.5 py-1 text-xs font-bold text-on-primary-fixed">
                      <Lock className="h-3.5 w-3.5" />
                      Zero Answer Leakage
                    </div>
                    <h3 className="font-headline text-xl font-bold text-on-surface">
                      Server-Authoritative Quiz Lifecycle
                    </h3>
                    <p className="mt-2 max-w-xl text-sm leading-relaxed text-on-surface-variant">
                      Option truth values and explanations stay strictly in PostgreSQL until attempt
                      finalization or live question reveal—preventing inspect-element or network cheating.
                    </p>
                  </div>

                  <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
                    {[
                      { step: '01', title: 'Snapshot Order', desc: 'Shuffled per attempt, survives reload' },
                      { step: '02', title: 'Idempotent Upsert', desc: 'Checked against server UTC deadline' },
                      { step: '03', title: 'Atomic Grading', desc: 'Single tx awards score, XP & streak' },
                    ].map((s) => (
                      <div
                        key={s.step}
                        className="rounded-xl border border-outline-variant/40 bg-surface-container-low/80 p-3.5 transition-colors duration-200 hover:border-primary/40 hover:bg-surface-container"
                      >
                        <span className="font-mono text-xs font-bold text-primary">{s.step}</span>
                        <p className="mt-1 font-headline text-sm font-bold text-on-surface">{s.title}</p>
                        <p className="mt-0.5 text-xs text-on-surface-variant">{s.desc}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </SpotlightCard>

              <SpotlightCard className="p-7 shadow-sm" spotlightColor="rgba(6, 182, 212, 0.2)">
                <div className="flex h-full flex-col justify-between">
                  <div>
                    <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-secondary-fixed text-on-secondary-fixed transition-transform duration-300 group-hover:scale-105">
                      <Radio className="h-5 w-5" />
                    </div>
                    <h3 className="font-headline text-xl font-bold text-on-surface">
                      6-Digit PIN Multiplayer
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-on-surface-variant">
                      Low-latency Socket.IO <code className="font-mono text-primary">/live</code> rooms
                      with speed + streak multipliers, auto-reveal, and reconnect state sync.
                    </p>
                  </div>
                  <div className="mt-6 rounded-xl border border-outline-variant/30 bg-surface-container-low/80 px-3.5 py-2.5 font-mono text-xs text-on-surface-variant">
                    multiplier = 0.5 + 0.5 × (remaining / total)
                  </div>
                </div>
              </SpotlightCard>

              <SpotlightCard className="p-7 shadow-sm" spotlightColor="rgba(245, 158, 11, 0.2)">
                <div className="flex h-full flex-col justify-between">
                  <div>
                    <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-tertiary-fixed text-on-tertiary-fixed transition-transform duration-300 group-hover:scale-105">
                      <Award className="h-5 w-5" />
                    </div>
                    <h3 className="font-headline text-xl font-bold text-on-surface">
                      Transactional XP Ledger
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-on-surface-variant">
                      Idempotency-keyed XP rewards drive level progression, daily learning streaks,
                      achievements, and global rankings.
                    </p>
                  </div>
                  <div className="mt-6 rounded-xl border border-outline-variant/30 bg-surface-container-low/80 px-3.5 py-2.5 font-mono text-xs text-tertiary">
                    level = floor(sqrt(totalXp / 100)) + 1
                  </div>
                </div>
              </SpotlightCard>

              <SpotlightCard className="p-7 shadow-sm md:col-span-2" spotlightColor="rgba(99, 102, 241, 0.18)">
                <div className="flex h-full flex-col justify-between">
                  <div>
                    <div className="mb-3 inline-flex items-center gap-2 rounded-lg bg-surface-container px-2.5 py-1 font-mono text-xs font-bold text-on-surface">
                      <Terminal className="h-3.5 w-3.5 text-secondary" />
                      Role-Isolated Workflows
                    </div>
                    <h3 className="font-headline text-xl font-bold text-on-surface">
                      Unified Platform for Learners, Faculty &amp; Moderators
                    </h3>
                  </div>

                  <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div className="rounded-xl border border-outline-variant/30 bg-surface-container-low/80 p-4 transition-colors duration-200 hover:border-primary/40 hover:bg-surface-container">
                      <div className="flex items-center gap-2 font-headline text-sm font-bold text-on-surface">
                        <Play className="h-4 w-4 text-primary" />
                        Student Portal
                      </div>
                      <p className="mt-1 text-xs text-on-surface-variant">
                        Dashboard telemetry, accuracy breakdowns, review history, and custom profiles.
                      </p>
                    </div>
                    <div className="rounded-xl border border-outline-variant/30 bg-surface-container-low/80 p-4 transition-colors duration-200 hover:border-secondary/40 hover:bg-surface-container">
                      <div className="flex items-center gap-2 font-headline text-sm font-bold text-on-surface">
                        <Layers className="h-4 w-4 text-secondary" />
                        Instructor Studio
                      </div>
                      <p className="mt-1 text-xs text-on-surface-variant">
                        Split-pane quiz builder, question bank cloning, and per-item diagnostics.
                      </p>
                    </div>
                    <div className="rounded-xl border border-outline-variant/30 bg-surface-container-low/80 p-4 transition-colors duration-200 hover:border-tertiary/40 hover:bg-surface-container">
                      <div className="flex items-center gap-2 font-headline text-sm font-bold text-on-surface">
                        <BarChart3 className="h-4 w-4 text-tertiary" />
                        Admin &amp; Audit
                      </div>
                      <p className="mt-1 text-xs text-on-surface-variant">
                        Content moderation queue, role enforcement, categories, and audit logs.
                      </p>
                    </div>
                  </div>
                </div>
              </SpotlightCard>
            </div>
          </div>
        </section>

        {/* Bottom Architectural CTA */}
        <section className="mx-auto w-full max-w-7xl px-6 py-16 lg:px-10">
          <div className="flex flex-col items-start justify-between gap-8 rounded-3xl border border-primary/25 bg-surface-container-lowest p-8 shadow-lg sm:p-12 lg:flex-row lg:items-center">
            <div className="max-w-2xl space-y-2">
              <div className="inline-flex items-center gap-1.5 font-mono text-xs font-bold uppercase tracking-wider text-primary">
                <Sparkles className="h-4 w-4" />
                Ready in Under a Minute
              </div>
              <h2 className="font-headline text-2xl font-bold text-on-surface sm:text-3xl">
                Build an assessment or step into a live arena right now.
              </h2>
              <p className="text-sm text-on-surface-variant sm:text-base">
                Free workspace for students and educators, backed by real PostgreSQL persistence.
              </p>
            </div>
            <div className="flex w-full shrink-0 flex-wrap items-center gap-3 lg:w-auto">
              <Link
                to={canHost ? '/instructor/quizzes' : '/register'}
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-primary px-6 py-3.5 font-headline text-sm font-bold text-on-primary shadow-sm transition hover:bg-primary-container sm:flex-initial"
              >
                <BookOpen className="h-4 w-4" />
                <span>{canHost ? 'Open Quiz Studio' : 'Create Free Account'}</span>
              </Link>
              <Link
                to="/join"
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border border-outline-variant bg-surface-container-low px-6 py-3.5 font-headline text-sm font-bold text-on-surface transition hover:bg-surface-container sm:flex-initial"
              >
                <Users className="h-4 w-4 text-secondary" />
                <span>Join with PIN</span>
              </Link>
            </div>
          </div>
        </section>
      </main>

      {/* Structured Footer */}
      <footer className="border-t border-outline-variant/40 bg-surface-container-low/60 py-10">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-6 px-6 text-xs text-on-surface-variant sm:flex-row sm:items-center lg:px-10">
          <div className="flex items-center gap-2.5">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary text-on-primary">
              <Zap className="h-4 w-4" />
            </div>
            <span className="font-headline text-sm font-bold text-on-surface">QuizPulse</span>
            <span className="text-outline-variant">·</span>
            <span>Interactive &amp; Live Assessment Platform</span>
          </div>

          <div className="flex flex-wrap items-center gap-5 font-medium">
            <Link to="/explore" className="hover:text-primary">
              Explore Quizzes
            </Link>
            <Link to="/join" className="hover:text-primary">
              Join Room
            </Link>
            <Link to="/leaderboards" className="hover:text-primary">
              Leaderboards
            </Link>
            <Link to="/login" className="hover:text-primary">
              Sign In
            </Link>
            <Link to="/register" className="hover:text-primary">
              Register
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
