import { Link, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowRight,
  Award,
  BarChart3,
  CheckCircle2,
  ChevronRight,
  Clock,
  Flame,
  Pin,
  Sparkles,
  Trash2,
  Trophy,
  Zap,
} from 'lucide-react';
import {
  type AttemptSummaryDto,
  type GamificationSummaryDto,
  type QuizSummaryDto,
} from '@quizpulse/shared';
import { AppShell } from '@/components/layout/AppShell';
import { QuizCard } from '@/components/quiz/QuizCard';
import { Alert, Skeleton } from '@/components/ui/Alert';
import { CardGridSkeleton, EmptyState, ErrorState } from '@/components/ui/StateBoundary';
import { apiFetch } from '@/lib/api';
import { useAuthStore } from '@/store/auth.store';

interface StudentAnalyticsOverview {
  totalAttempts: number;
  totalQuestionsAnswered: number;
  totalCorrect: number;
  averageAccuracyPct: number;
  passRatePct: number;
}

export function StudentDashboardPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user } = useAuthStore();

  const gamificationQuery = useQuery({
    queryKey: ['gamification', 'me'],
    queryFn: () => apiFetch<GamificationSummaryDto>('/gamification/me'),
  });

  const analyticsQuery = useQuery({
    queryKey: ['analytics', 'student'],
    queryFn: () => apiFetch<StudentAnalyticsOverview>('/analytics/student/overview?days=30'),
  });

  const attemptsQuery = useQuery({
    queryKey: ['attempts', 'mine'],
    queryFn: () => apiFetch<AttemptSummaryDto[]>('/attempts/mine'),
  });

  const quizzesQuery = useQuery({
    queryKey: ['quizzes', 'recommended'],
    queryFn: () => apiFetch<QuizSummaryDto[]>('/quizzes?limit=6&sort=popular'),
  });

  const startMutation = useMutation({
    mutationFn: (quizId: string) =>
      apiFetch<{ id: string }>(`/quizzes/${quizId}/attempts`, { method: 'POST' }),
    onSuccess: (attempt) => navigate(`/play/${attempt.id}`),
  });

  const abandonMutation = useMutation({
    mutationFn: (attemptId: string) =>
      apiFetch(`/attempts/${attemptId}/abandon`, { method: 'POST' }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['attempts', 'mine'] }),
  });

  const activeAttempt = attemptsQuery.data?.find((a) => a.status === 'IN_PROGRESS');
  const gam = gamificationQuery.data;
  const stats = analyticsQuery.data;
  const accuracy = stats?.averageAccuracyPct ?? 0;

  return (
    <AppShell>
      <div className="flex flex-col space-y-8">
        {/* Greeting Header matching STU-01 */}
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div>
            <div className="mb-1.5 flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-secondary-fixed px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-on-secondary-fixed">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-secondary" />
                Active Learning Session
              </span>
              <span className="text-xs font-medium text-on-surface-variant">
                {new Date().toLocaleDateString(undefined, {
                  weekday: 'long',
                  month: 'short',
                  day: 'numeric',
                })}
              </span>
            </div>
            <h1 className="font-headline text-2xl font-extrabold tracking-tight text-on-surface lg:text-3xl">
              Welcome back, {user?.displayName ?? 'Scholar'}!{' '}
              <Zap className="inline h-6 w-6 text-tertiary" />
            </h1>
            <p className="mt-1 text-sm font-medium text-on-surface-variant">
              Continue an in-progress drill or start a new quiz to build your streak.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Link
              to="/explore"
              className="flex items-center gap-1.5 rounded-xl bg-surface-container px-3.5 py-2 text-xs font-semibold text-on-surface transition-colors hover:bg-surface-container-high"
            >
              Browse All Quizzes
            </Link>
          </div>
        </div>

        {/* Section 1: Top Metrics Stat Row (XP, Streak, Accuracy) */}
        <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
          {/* Card 1: XP Mastery Rank */}
          <div className="relative flex flex-col justify-between overflow-hidden rounded-xl bg-surface-container-lowest p-5 shadow-sm">
            <div className="flex items-start justify-between">
              <div className="flex flex-col">
                <span className="text-[11px] font-bold uppercase tracking-wider text-on-surface-variant">
                  XP Mastery Rank
                </span>
                {gamificationQuery.isLoading ? (
                  <Skeleton className="mt-1 h-7 w-24" />
                ) : (
                  <span className="mt-0.5 font-headline text-xl font-extrabold text-on-surface">
                    Level {gam?.level ?? user?.level ?? 1}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1 rounded-full bg-primary-fixed px-2.5 py-1 font-headline text-xs font-bold text-on-primary-fixed">
                <Sparkles className="h-3.5 w-3.5" />
                {gam?.totalXp ?? user?.totalXp ?? 0} XP
              </div>
            </div>

            <div className="my-5">
              <div className="mb-2 flex items-baseline justify-between">
                <span className="font-headline text-sm font-bold text-on-surface">
                  {gam?.totalXp ?? 0}{' '}
                  <span className="text-xs font-medium text-on-surface-variant">
                    / {gam?.nextLevelXp ?? 100} XP
                  </span>
                </span>
                <span className="font-headline text-[11px] font-semibold text-primary">
                  {gam?.progressPct ?? 0}% Complete
                </span>
              </div>
              <div className="h-3 w-full overflow-hidden rounded-full bg-surface-container p-0.5">
                <div
                  className="h-full rounded-full bg-primary-container transition-all duration-700"
                  style={{ width: `${gam?.progressPct ?? 0}%` }}
                />
              </div>
            </div>

            <Link
              to="/achievements"
              className="-mx-5 -mb-5 flex items-center justify-between bg-surface-container-low/60 px-5 py-3 text-xs text-on-surface-variant hover:text-primary"
            >
              <span>
                <strong>{Math.max(0, (gam?.nextLevelXp ?? 100) - (gam?.totalXp ?? 0))} XP</strong>{' '}
                to Level {(gam?.level ?? 1) + 1}
              </span>
              <ChevronRight className="h-4 w-4" />
            </Link>
          </div>

          {/* Card 2: Consistency Streak */}
          <div className="relative flex flex-col justify-between overflow-hidden rounded-xl bg-surface-container-lowest p-5 shadow-sm">
            <div className="flex items-start justify-between">
              <div className="flex flex-col">
                <span className="text-[11px] font-bold uppercase tracking-wider text-on-surface-variant">
                  Consistency Surge
                </span>
                <div className="mt-0.5 flex items-center gap-2">
                  <span className="font-headline text-xl font-extrabold text-on-surface">
                    {gam?.streak.currentStreak ?? 0}-Day Streak
                  </span>
                  <Flame className="h-5 w-5 text-tertiary-container" />
                </div>
              </div>
              <div className="flex items-center gap-1 rounded-full bg-tertiary-fixed px-2.5 py-1 font-headline text-xs font-bold text-on-tertiary-fixed">
                Best: {gam?.streak.longestStreak ?? 0}d
              </div>
            </div>

            <div className="my-4">
              <div className="flex items-center gap-1.5 py-1">
                {Array.from({ length: 7 }).map((_, idx) => {
                  const active = idx < Math.min(7, gam?.streak.currentStreak ?? 0);
                  return (
                    <div
                      key={idx}
                      className={`h-2 flex-1 rounded-full ${
                        active ? 'bg-tertiary' : 'bg-surface-container'
                      }`}
                    />
                  );
                })}
              </div>
              <p className="mt-2 text-xs text-on-surface-variant">
                {(gam?.streak.currentStreak ?? 0) > 0
                  ? 'Keep your daily streak alive by completing 1 quiz today.'
                  : 'Complete any quiz today to start your daily learning streak.'}
              </p>
            </div>

            <Link
              to="/achievements"
              className="-mx-5 -mb-5 flex items-center justify-between bg-surface-container-low/60 px-5 py-3 text-xs font-semibold text-tertiary"
            >
              <span>
                {gam?.achievements.filter((a) => a.unlocked).length ?? 0} /{' '}
                {gam?.achievements.length ?? 0} Badges Unlocked
              </span>
              <ChevronRight className="h-4 w-4" />
            </Link>
          </div>

          {/* Card 3: Overall Accuracy with SVG Ring */}
          <div className="relative flex flex-col justify-between overflow-hidden rounded-xl bg-surface-container-lowest p-5 shadow-sm">
            <div className="flex items-start justify-between">
              <div className="flex flex-col">
                <span className="text-[11px] font-bold uppercase tracking-wider text-on-surface-variant">
                  30-Day Accuracy
                </span>
                <span className="mt-0.5 font-headline text-2xl font-extrabold text-on-surface">
                  {accuracy}%
                </span>
              </div>

              <div className="relative flex h-12 w-12 items-center justify-center">
                <svg className="h-full w-full -rotate-90" viewBox="0 0 36 36">
                  <path
                    className="text-surface-container-high"
                    d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="3.5"
                  />
                  <path
                    className="text-secondary"
                    d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                    fill="none"
                    stroke="currentColor"
                    strokeDasharray={`${accuracy}, 100`}
                    strokeLinecap="round"
                    strokeWidth="3.5"
                  />
                </svg>
                <CheckCircle2 className="absolute h-4 w-4 text-secondary" />
              </div>
            </div>

            <div className="my-4">
              <div className="flex items-center justify-between text-xs text-on-surface-variant">
                <span>Questions Correct:</span>
                <span className="font-headline font-bold text-on-surface">
                  {stats?.totalCorrect ?? 0} / {stats?.totalQuestionsAnswered ?? 0}
                </span>
              </div>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-surface-container">
                <div className="h-1.5 rounded-full bg-secondary" style={{ width: `${accuracy}%` }} />
              </div>
            </div>

            <Link
              to="/analytics"
              className="-mx-5 -mb-5 flex items-center justify-between bg-surface-container-low/60 px-5 py-3 text-xs text-on-surface-variant hover:text-secondary"
            >
              <span>{stats?.totalAttempts ?? 0} completed attempts (30d)</span>
              <ChevronRight className="h-4 w-4" />
            </Link>
          </div>
        </div>

        {/* Section 2: In-Progress Attempt Resume Banner (matching STU-01) */}
        {activeAttempt && (
          <div className="relative overflow-hidden rounded-2xl bg-surface-container-lowest p-6 shadow-md">
            <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-primary via-secondary to-primary-container" />
            <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
              <div className="min-w-0 flex-1 space-y-2.5">
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="inline-flex items-center gap-1 rounded-full bg-secondary-fixed px-2.5 py-0.5 font-headline text-xs font-bold uppercase tracking-wider text-on-secondary-fixed">
                    <span className="h-1.5 w-1.5 animate-ping rounded-full bg-secondary" />
                    In Progress Drill
                  </span>
                  <span className="text-xs font-semibold text-on-surface-variant">
                    {activeAttempt.categoryName}
                  </span>
                  {activeAttempt.expiresAt && (
                    <span className="inline-flex items-center gap-1 rounded-lg bg-surface-container px-2 py-0.5 font-mono text-xs font-bold text-tertiary">
                      <Clock className="h-3.5 w-3.5" />
                      Deadline: {new Date(activeAttempt.expiresAt).toLocaleTimeString()}
                    </span>
                  )}
                </div>

                <h2 className="truncate font-headline text-xl font-extrabold text-on-surface">
                  {activeAttempt.quizTitle}
                </h2>
                <p className="text-xs text-on-surface-variant">
                  {activeAttempt.totalQuestions} questions · Refresh recovery ready
                </p>
              </div>

              <div className="flex shrink-0 flex-row items-center gap-3 lg:flex-col lg:items-end">
                <Link
                  to={`/play/${activeAttempt.id}`}
                  className="flex items-center gap-2 rounded-xl bg-primary px-6 py-3 font-headline text-sm font-bold text-on-primary shadow-md transition-all hover:bg-primary-container"
                >
                  <span>Resume Quiz Now</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <button
                  type="button"
                  disabled={abandonMutation.isPending}
                  onClick={() => abandonMutation.mutate(activeAttempt.id)}
                  className="flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold text-on-surface-variant transition-colors hover:bg-error-container/50 hover:text-error"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Discard Attempt</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {startMutation.isError && (
          <Alert variant="error">{(startMutation.error as Error).message}</Alert>
        )}

        {/* Section 3: Recommended Quizzes Grid */}
        <div className="space-y-4">
          <div className="flex flex-col justify-between gap-3 md:flex-row md:items-center">
            <div>
              <h2 className="font-headline text-lg font-extrabold text-on-surface">
                Recommended For You
              </h2>
              <p className="text-xs text-on-surface-variant">
                Published quizzes ready for self-paced practice
              </p>
            </div>
            <Link to="/explore" className="text-xs font-bold text-primary hover:underline">
              View full catalog →
            </Link>
          </div>

          {quizzesQuery.isLoading ? (
            <CardGridSkeleton count={3} />
          ) : quizzesQuery.isError ? (
            <ErrorState
              message={(quizzesQuery.error as Error).message}
              onRetry={() => void quizzesQuery.refetch()}
            />
          ) : !quizzesQuery.data || quizzesQuery.data.length === 0 ? (
            <EmptyState
              title="No published quizzes available yet"
              description="Once instructors publish quizzes, they will appear here for practice."
            />
          ) : (
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
              {quizzesQuery.data.map((quiz) => (
                <QuizCard
                  key={quiz.id}
                  quiz={quiz}
                  onStartSolo={(id) => startMutation.mutate(id)}
                  busy={startMutation.isPending}
                />
              ))}
            </div>
          )}
        </div>

        {/* Quick Shortcuts Row */}
        <div className="grid grid-cols-1 gap-4 pt-2 md:grid-cols-4">
          <Link
            to="/join"
            className="flex items-center gap-3 rounded-xl bg-surface-container-low p-4 transition-colors hover:bg-surface-container"
          >
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary text-on-primary">
              <Pin className="h-5 w-5" />
            </div>
            <div>
              <div className="font-headline text-xs font-bold text-on-surface">Join Live Arena</div>
              <div className="text-[11px] text-on-surface-variant">Enter 6-digit PIN</div>
            </div>
          </Link>

          <Link
            to="/achievements"
            className="flex items-center gap-3 rounded-xl bg-surface-container-low p-4 transition-colors hover:bg-surface-container"
          >
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-tertiary text-on-tertiary">
              <Award className="h-5 w-5" />
            </div>
            <div>
              <div className="font-headline text-xs font-bold text-on-surface">Badges &amp; XP</div>
              <div className="text-[11px] text-on-surface-variant">View XP ledger</div>
            </div>
          </Link>

          <Link
            to="/leaderboards"
            className="flex items-center gap-3 rounded-xl bg-surface-container-low p-4 transition-colors hover:bg-surface-container"
          >
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-secondary text-on-secondary">
              <Trophy className="h-5 w-5" />
            </div>
            <div>
              <div className="font-headline text-xs font-bold text-on-surface">Leaderboards</div>
              <div className="text-[11px] text-on-surface-variant">Global &amp; weekly ranks</div>
            </div>
          </Link>

          <Link
            to="/analytics"
            className="flex items-center gap-3 rounded-xl bg-surface-container-low p-4 transition-colors hover:bg-surface-container"
          >
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-surface-container-highest text-primary">
              <BarChart3 className="h-5 w-5" />
            </div>
            <div>
              <div className="font-headline text-xs font-bold text-on-surface">Mastery Report</div>
              <div className="text-[11px] text-on-surface-variant">Category accuracy</div>
            </div>
          </Link>
        </div>
      </div>
    </AppShell>
  );
}
