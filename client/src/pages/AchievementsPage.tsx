import { useQuery } from '@tanstack/react-query';
import { Award, Flame, Lock, Sparkles } from 'lucide-react';
import type { GamificationSummaryDto, XpTransactionDto } from '@quizpulse/shared';
import { AppShell } from '@/components/layout/AppShell';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { ErrorState } from '@/components/ui/StateBoundary';
import { apiFetch } from '@/lib/api';

export function AchievementsPage() {
  const gamQuery = useQuery({
    queryKey: ['gamification', 'me'],
    queryFn: () => apiFetch<GamificationSummaryDto>('/gamification/me'),
  });

  const historyQuery = useQuery({
    queryKey: ['gamification', 'xp-history'],
    queryFn: () => apiFetch<XpTransactionDto[]>('/gamification/xp-history?limit=20'),
  });

  return (
    <AppShell>
      <div className="space-y-8">
        <div>
          <h1 className="font-headline text-2xl font-extrabold text-on-surface">
            Achievements &amp; XP Ledger
          </h1>
          <p className="text-sm text-on-surface-variant">
            Every XP credit is backed by an idempotent PostgreSQL ledger transaction.
          </p>
        </div>

        {gamQuery.isError ? (
          <ErrorState
            message={(gamQuery.error as Error).message}
            onRetry={() => void gamQuery.refetch()}
          />
        ) : (
          <>
            <div className="grid gap-4 sm:grid-cols-3">
              <Card className="rounded-2xl border-0 bg-surface-container-lowest p-5 shadow-sm">
                <div className="text-xs font-bold uppercase text-on-surface-variant">Scholar Level</div>
                <div className="mt-1 font-headline text-2xl font-extrabold text-primary">
                  Level {gamQuery.data?.level ?? 1}
                </div>
                <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-surface-container">
                  <div
                    className="h-full bg-primary"
                    style={{ width: `${gamQuery.data?.progressPct ?? 0}%` }}
                  />
                </div>
              </Card>

              <Card className="rounded-2xl border-0 bg-surface-container-lowest p-5 shadow-sm">
                <div className="text-xs font-bold uppercase text-on-surface-variant">Total XP</div>
                <div className="mt-1 flex items-center gap-2 font-mono text-2xl font-extrabold text-tertiary">
                  <Sparkles className="h-5 w-5" />
                  {gamQuery.data?.totalXp ?? 0} XP
                </div>
              </Card>

              <Card className="rounded-2xl border-0 bg-surface-container-lowest p-5 shadow-sm">
                <div className="text-xs font-bold uppercase text-on-surface-variant">Daily Streak</div>
                <div className="mt-1 flex items-center gap-2 font-headline text-2xl font-extrabold text-on-surface">
                  <Flame className="h-5 w-5 text-tertiary" />
                  {gamQuery.data?.streak.currentStreak ?? 0} days
                </div>
              </Card>
            </div>

            <div>
              <h2 className="mb-4 font-headline text-lg font-bold text-on-surface">Badge Showcase</h2>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {gamQuery.data?.achievements.map((ach) => (
                  <Card
                    key={ach.id}
                    className={`rounded-2xl border-0 p-5 shadow-sm ${
                      ach.unlocked
                        ? 'bg-surface-container-lowest ring-2 ring-primary/20'
                        : 'bg-surface-container-low/70 opacity-75'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div
                        className={`flex h-10 w-10 items-center justify-center rounded-xl ${
                          ach.unlocked
                            ? 'bg-primary text-on-primary'
                            : 'bg-surface-container text-on-surface-variant'
                        }`}
                      >
                        {ach.unlocked ? <Award className="h-5 w-5" /> : <Lock className="h-4 w-4" />}
                      </div>
                      <Badge variant={ach.unlocked ? 'success' : 'muted'}>
                        +{ach.xpReward} XP
                      </Badge>
                    </div>
                    <h3 className="mt-3 font-headline text-base font-bold text-on-surface">
                      {ach.name}
                    </h3>
                    <p className="mt-1 text-xs text-on-surface-variant">{ach.description}</p>
                  </Card>
                ))}
              </div>
            </div>
          </>
        )}

        <Card className="overflow-hidden rounded-2xl border-0 bg-surface-container-lowest shadow-sm">
          <div className="border-b border-surface-container px-5 py-4">
            <h2 className="font-headline text-base font-bold text-on-surface">Recent XP Transactions</h2>
          </div>
          {historyQuery.data && historyQuery.data.length > 0 ? (
            <table className="w-full text-left text-sm">
              <tbody className="divide-y divide-surface-container">
                {historyQuery.data.map((tx) => (
                  <tr key={tx.id}>
                    <td className="px-5 py-3 text-on-surface">{tx.description}</td>
                    <td className="px-5 py-3 font-mono text-xs text-on-surface-variant">
                      {tx.sourceType}
                    </td>
                    <td className="px-5 py-3 text-right font-mono font-bold text-tertiary">
                      +{tx.amount} XP
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="p-6 text-sm text-on-surface-variant">No XP transactions recorded yet.</p>
          )}
        </Card>
      </div>
    </AppShell>
  );
}
