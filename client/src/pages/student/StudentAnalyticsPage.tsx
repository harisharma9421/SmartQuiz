import { useQuery } from '@tanstack/react-query';
import { AppShell } from '@/components/layout/AppShell';
import { Card } from '@/components/ui/Card';
import { EmptyState, ErrorState } from '@/components/ui/StateBoundary';
import { apiFetch } from '@/lib/api';

interface StudentAnalyticsOverview {
  totalAttempts: number;
  totalQuestionsAnswered: number;
  totalCorrect: number;
  averageAccuracyPct: number;
  passRatePct: number;
  categoryBreakdown: Array<{ category: string; attempts: number; averageAccuracyPct: number }>;
  recentTrend: Array<{ date: string; accuracyPct: number; quizTitle: string }>;
}

export function StudentAnalyticsPage() {
  const query = useQuery({
    queryKey: ['analytics', 'student', 'full'],
    queryFn: () => apiFetch<StudentAnalyticsOverview>('/analytics/student/overview?days=90'),
  });

  return (
    <AppShell>
      <div className="space-y-6">
        <div>
          <h1 className="font-headline text-2xl font-extrabold text-on-surface">
            Learning Mastery Analytics
          </h1>
          <p className="text-sm text-on-surface-variant">
            90-day performance breakdown computed from your submitted PostgreSQL attempts.
          </p>
        </div>

        {query.isLoading ? (
          <Card className="p-8 text-sm text-on-surface-variant">Loading analytics...</Card>
        ) : query.isError ? (
          <ErrorState message={(query.error as Error).message} onRetry={() => void query.refetch()} />
        ) : !query.data || query.data.totalAttempts === 0 ? (
          <EmptyState
            title="No analytics data yet"
            description="Complete at least one quiz to generate category mastery and accuracy charts."
          />
        ) : (
          <>
            <div className="grid gap-4 sm:grid-cols-3">
              <Card className="rounded-2xl border-0 bg-surface-container-lowest p-5 shadow-sm">
                <div className="text-xs font-bold uppercase text-on-surface-variant">Attempts (90d)</div>
                <div className="mt-1 font-mono text-2xl font-extrabold text-on-surface">
                  {query.data.totalAttempts}
                </div>
              </Card>
              <Card className="rounded-2xl border-0 bg-surface-container-lowest p-5 shadow-sm">
                <div className="text-xs font-bold uppercase text-on-surface-variant">Avg Accuracy</div>
                <div className="mt-1 font-mono text-2xl font-extrabold text-primary">
                  {query.data.averageAccuracyPct}%
                </div>
              </Card>
              <Card className="rounded-2xl border-0 bg-surface-container-lowest p-5 shadow-sm">
                <div className="text-xs font-bold uppercase text-on-surface-variant">Pass Rate</div>
                <div className="mt-1 font-mono text-2xl font-extrabold text-secondary">
                  {query.data.passRatePct}%
                </div>
              </Card>
            </div>

            <Card className="rounded-2xl border-0 bg-surface-container-lowest p-6 shadow-sm">
              <h2 className="mb-4 font-headline text-base font-bold text-on-surface">
                Category Mastery Breakdown
              </h2>
              <div className="space-y-4">
                {query.data.categoryBreakdown.map((cat) => (
                  <div key={cat.category} className="space-y-1.5">
                    <div className="flex justify-between text-xs font-semibold">
                      <span>
                        {cat.category} ({cat.attempts} attempts)
                      </span>
                      <span className="font-mono text-primary">{cat.averageAccuracyPct}%</span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-surface-container">
                      <div
                        className="h-full rounded-full bg-primary"
                        style={{ width: `${cat.averageAccuracyPct}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          </>
        )}
      </div>
    </AppShell>
  );
}
