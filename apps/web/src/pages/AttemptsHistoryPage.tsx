import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import type { AttemptSummaryDto } from '@quizpulse/shared';
import { AppShell } from '@/components/layout/AppShell';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { EmptyState, ErrorState } from '@/components/ui/StateBoundary';
import { apiFetch } from '@/lib/api';

export function AttemptsHistoryPage() {
  const query = useQuery({
    queryKey: ['attempts', 'mine'],
    queryFn: () => apiFetch<AttemptSummaryDto[]>('/attempts/mine'),
  });

  return (
    <AppShell>
      <div className="space-y-6">
        <div>
          <h1 className="font-headline text-2xl font-extrabold text-on-surface">My Quiz Attempts</h1>
          <p className="text-sm text-on-surface-variant">
            Resume active attempts or review completed breakdowns and explanations.
          </p>
        </div>

        {query.isLoading ? (
          <Card className="p-8 text-center text-sm text-on-surface-variant">Loading attempts...</Card>
        ) : query.isError ? (
          <ErrorState message={(query.error as Error).message} onRetry={() => void query.refetch()} />
        ) : !query.data || query.data.length === 0 ? (
          <EmptyState
            title="No quiz attempts yet"
            description="Explore published quizzes and complete your first solo drill."
          />
        ) : (
          <Card className="overflow-hidden rounded-2xl border-0 bg-surface-container-lowest shadow-sm">
            <table className="w-full text-left text-sm">
              <thead className="bg-surface-container-low text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
                <tr>
                  <th className="px-5 py-3.5">Quiz</th>
                  <th className="px-5 py-3.5">Status</th>
                  <th className="px-5 py-3.5">Score</th>
                  <th className="px-5 py-3.5">XP</th>
                  <th className="px-5 py-3.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-container">
                {query.data.map((att) => (
                  <tr key={att.id} className="hover:bg-surface-container-low/40">
                    <td className="px-5 py-3.5">
                      <div className="font-semibold text-on-surface">{att.quizTitle}</div>
                      <div className="text-xs text-on-surface-variant">{att.categoryName}</div>
                    </td>
                    <td className="px-5 py-3.5">
                      <Badge
                        variant={
                          att.status === 'IN_PROGRESS'
                            ? 'live'
                            : att.passed
                              ? 'success'
                              : 'muted'
                        }
                      >
                        {att.status}
                      </Badge>
                    </td>
                    <td className="px-5 py-3.5 font-mono text-xs">
                      {att.score}/{att.maxScore} ({att.accuracyPct}%)
                    </td>
                    <td className="px-5 py-3.5 font-mono text-xs font-bold text-tertiary">
                      +{att.xpAwarded} XP
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      {att.status === 'IN_PROGRESS' ? (
                        <Link
                          to={`/play/${att.id}`}
                          className="rounded-lg bg-primary px-3 py-1.5 text-xs font-bold text-on-primary"
                        >
                          Resume
                        </Link>
                      ) : att.status === 'SUBMITTED' || att.status === 'EXPIRED' ? (
                        <Link
                          to={`/attempts/${att.id}/review`}
                          className="rounded-lg bg-surface-container px-3 py-1.5 text-xs font-bold text-primary hover:bg-surface-container-high"
                        >
                          Review
                        </Link>
                      ) : (
                        <span className="text-xs text-on-surface-variant">Discarded</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        )}
      </div>
    </AppShell>
  );
}
