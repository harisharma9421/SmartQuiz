import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Crown, Trophy, Zap } from 'lucide-react';
import type { LeaderboardRowDto } from '@quizpulse/shared';
import { AppShell } from '@/components/layout/AppShell';
import { Card } from '@/components/ui/Card';
import { EmptyState, ErrorState } from '@/components/ui/StateBoundary';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { apiFetch } from '@/lib/api';
import { useAuthStore } from '@/store/auth.store';

export function LeaderboardsPage() {
  const { user } = useAuthStore();
  const [tab, setTab] = useState<'global' | 'weekly'>('global');

  const query = useQuery({
    queryKey: ['leaderboards', tab],
    queryFn: () => apiFetch<LeaderboardRowDto[]>(`/leaderboards/${tab}?limit=50`),
  });

  const body = (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="font-headline text-2xl font-extrabold text-on-surface sm:text-3xl">
            Scholar Leaderboards
          </h1>
          <p className="text-sm text-on-surface-variant">
            Ranked directly from the PostgreSQL &amp; Redis XP ledger.
          </p>
        </div>

        <div className="flex rounded-xl bg-surface-container-low p-1">
          {(['global', 'weekly'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`rounded-lg px-4 py-2 text-xs font-bold capitalize transition-all ${
                tab === t
                  ? 'bg-primary text-on-primary shadow-sm'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              {t === 'global' ? 'All-Time Global' : 'Weekly Rolling'}
            </button>
          ))}
        </div>
      </div>

      {query.isLoading ? (
        <Card className="p-8 text-center text-sm text-on-surface-variant">Loading rankings...</Card>
      ) : query.isError ? (
        <ErrorState message={(query.error as Error).message} onRetry={() => void query.refetch()} />
      ) : !query.data || query.data.length === 0 ? (
        <EmptyState
          title="No XP rankings yet"
          description="Complete quizzes or live games to earn XP and appear on the leaderboard."
        />
      ) : (
        <Card className="overflow-hidden rounded-2xl border-0 bg-surface-container-lowest shadow-sm">
          <table className="w-full text-left text-sm">
            <thead className="bg-surface-container-low text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
              <tr>
                <th className="px-5 py-3.5">Rank</th>
                <th className="px-5 py-3.5">Scholar</th>
                <th className="px-5 py-3.5">Level</th>
                <th className="px-5 py-3.5 text-right">XP Earned</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-container">
              {query.data.map((row) => {
                const isMe = user?.id === row.userId;
                return (
                  <tr
                    key={row.userId}
                    className={isMe ? 'bg-primary-fixed/40 font-semibold' : 'hover:bg-surface-container-low/50'}
                  >
                    <td className="px-5 py-3.5 font-mono font-bold">
                      {row.rank <= 3 ? (
                        <span className="inline-flex items-center gap-1 text-tertiary">
                          <Crown className="h-4 w-4" /> #{row.rank}
                        </span>
                      ) : (
                        `#${row.rank}`
                      )}
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-2.5">
                        <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary-fixed text-xs font-bold text-on-primary-fixed">
                          {row.displayName.slice(0, 2).toUpperCase()}
                        </div>
                        <div>
                          <div className="text-on-surface">
                            {row.displayName} {isMe && <span className="text-xs text-primary">(You)</span>}
                          </div>
                          <div className="text-xs text-on-surface-variant">@{row.username}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-5 py-3.5 font-mono text-xs">
                      <span className="rounded-full bg-surface-container px-2.5 py-1 font-bold text-primary">
                        Lv.{row.level}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono font-bold text-tertiary">
                      {row.totalXp.toLocaleString()} XP
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );

  if (user) return <AppShell>{body}</AppShell>;

  return (
    <div className="min-h-screen bg-surface">
      <header className="border-b border-outline-variant/40 bg-surface-container-lowest px-6 py-4">
        <div className="mx-auto flex max-w-5xl items-center justify-between">
          <Link to="/" className="flex items-center gap-2 font-headline text-xl font-extrabold">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-on-primary">
              <Zap className="h-4 w-4" />
            </span>
            QuizPulse
          </Link>
          <div className="flex items-center gap-3">
            <ThemeToggle />
            <Link to="/explore" className="inline-flex items-center gap-1 text-sm font-semibold text-primary">
              <Trophy className="h-4 w-4" /> Explore Quizzes
            </Link>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-6 py-10">{body}</main>
    </div>
  );
}
