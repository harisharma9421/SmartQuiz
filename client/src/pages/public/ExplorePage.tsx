import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Search, Zap } from 'lucide-react';
import type { Difficulty, QuizSummaryDto } from '@quizpulse/shared';
import { AppShell } from '@/components/layout/AppShell';
import { QuizCard } from '@/components/quiz/QuizCard';
import { CardGridSkeleton, EmptyState, ErrorState } from '@/components/ui/StateBoundary';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { apiFetch } from '@/lib/api';
import { useAuthStore } from '@/store/auth.store';

interface CategoryItem {
  id: string;
  name: string;
  slug: string;
}

export function ExplorePage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user } = useAuthStore();

  const [q, setQ] = useState(searchParams.get('q') ?? '');
  const [category, setCategory] = useState(searchParams.get('category') ?? '');
  const [difficulty, setDifficulty] = useState<Difficulty | ''>('');
  const [sort, setSort] = useState<'newest' | 'popular'>('newest');

  const categoriesQuery = useQuery({
    queryKey: ['categories'],
    queryFn: () => apiFetch<CategoryItem[]>('/categories'),
  });

  const quizzesQuery = useQuery({
    queryKey: ['quizzes', 'explore', q, category, difficulty, sort],
    queryFn: () => {
      const p = new URLSearchParams({ sort, limit: '24' });
      if (q.trim()) p.set('q', q.trim());
      if (category) p.set('category', category);
      if (difficulty) p.set('difficulty', difficulty);
      return apiFetch<QuizSummaryDto[]>(`/quizzes?${p.toString()}`);
    },
  });

  const startAttemptMutation = useMutation({
    mutationFn: (quizId: string) =>
      apiFetch<{ id: string }>(`/quizzes/${quizId}/attempts`, { method: 'POST' }),
    onSuccess: (att) => navigate(`/play/${att.id}`),
  });

  const hostSessionMutation = useMutation({
    mutationFn: (quizId: string) =>
      apiFetch<{ pinCode: string }>('/sessions', {
        method: 'POST',
        body: JSON.stringify({ quizId }),
      }),
    onSuccess: (s) => navigate(`/live/${s.pinCode}`),
  });

  const canHost = user?.role === 'INSTRUCTOR' || user?.role === 'ADMIN';

  const content = (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="font-headline text-2xl font-extrabold text-on-surface sm:text-3xl">
            Explore Quizzes
          </h1>
          <p className="text-sm text-on-surface-variant">
            Discover public self-paced drills or launch a live multiplayer arena.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-on-surface-variant" />
            <input
              type="search"
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setSearchParams(e.target.value ? { q: e.target.value } : {});
              }}
              placeholder="Search title or topic..."
              className="h-10 rounded-xl border border-outline-variant bg-surface-container-lowest pl-9 pr-4 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
            />
          </div>

          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            aria-label="Filter by category"
            className="h-10 rounded-xl border border-outline-variant bg-surface-container-lowest px-3 text-sm"
          >
            <option value="">All Categories</option>
            {categoriesQuery.data?.map((c) => (
              <option key={c.id} value={c.slug}>
                {c.name}
              </option>
            ))}
          </select>

          <select
            value={difficulty}
            onChange={(e) => setDifficulty(e.target.value as Difficulty | '')}
            aria-label="Filter by difficulty"
            className="h-10 rounded-xl border border-outline-variant bg-surface-container-lowest px-3 text-sm"
          >
            <option value="">All Difficulties</option>
            <option value="EASY">Easy</option>
            <option value="MEDIUM">Medium</option>
            <option value="HARD">Hard</option>
          </select>

          <select
            value={sort}
            onChange={(e) => setSort(e.target.value as 'newest' | 'popular')}
            aria-label="Sort quizzes"
            className="h-10 rounded-xl border border-outline-variant bg-surface-container-lowest px-3 text-sm"
          >
            <option value="newest">Newest</option>
            <option value="popular">Most Played</option>
          </select>
        </div>
      </div>

      {quizzesQuery.isLoading ? (
        <CardGridSkeleton />
      ) : quizzesQuery.isError ? (
        <ErrorState
          message={(quizzesQuery.error as Error).message}
          onRetry={() => void quizzesQuery.refetch()}
        />
      ) : !quizzesQuery.data || quizzesQuery.data.length === 0 ? (
        <EmptyState
          title="No matching quizzes"
          description="Try clearing your filters or create a new quiz from Instructor Studio."
          actionLabel="Clear Filters"
          onAction={() => {
            setQ('');
            setCategory('');
            setDifficulty('');
          }}
        />
      ) : (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {quizzesQuery.data.map((quiz) => (
            <QuizCard
              key={quiz.id}
              quiz={quiz}
              canHost={canHost}
              onStartSolo={(id) => (user ? startAttemptMutation.mutate(id) : navigate('/login'))}
              onHostLive={(id) => (user ? hostSessionMutation.mutate(id) : navigate('/login'))}
              busy={startAttemptMutation.isPending || hostSessionMutation.isPending}
            />
          ))}
        </div>
      )}
    </div>
  );

  if (user) {
    return <AppShell>{content}</AppShell>;
  }

  return (
    <div className="min-h-screen bg-surface">
      <header className="border-b border-outline-variant/40 bg-surface-container-lowest px-6 py-4">
        <div className="mx-auto flex max-w-7xl items-center justify-between">
          <Link to="/" className="flex items-center gap-2 font-headline text-xl font-extrabold">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-on-primary">
              <Zap className="h-4 w-4" />
            </span>
            QuizPulse
          </Link>
          <div className="flex items-center gap-3">
            <ThemeToggle />
            <Link to="/login" className="text-sm font-semibold text-on-surface-variant hover:text-primary">
              Sign In
            </Link>
            <Link
              to="/register"
              className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-on-primary"
            >
              Get Started
            </Link>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-6 py-10">{content}</main>
    </div>
  );
}
