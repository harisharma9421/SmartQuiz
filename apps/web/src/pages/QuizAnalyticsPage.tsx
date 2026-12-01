import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft } from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { Card } from '@/components/ui/Card';
import { EmptyState, ErrorState } from '@/components/ui/StateBoundary';
import { apiFetch } from '@/lib/api';

interface InstructorQuizAnalytics {
  quizId: string;
  quizTitle: string;
  totalAttempts: number;
  averageScorePct: number;
  passRatePct: number;
  averageDurationSec: number;
  questionStats: Array<{
    questionId: string;
    prompt: string;
    answeredCount: number;
    correctRatePct: number;
  }>;
}

export function QuizAnalyticsPage() {
  const { id } = useParams<{ id: string }>();

  const query = useQuery({
    queryKey: ['analytics', 'instructor', id],
    queryFn: () => apiFetch<InstructorQuizAnalytics>(`/analytics/instructor/quizzes/${id}`),
    enabled: Boolean(id),
  });

  return (
    <AppShell>
      <div className="space-y-6">
        <Link
          to="/instructor/quizzes"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-on-surface-variant hover:text-primary"
        >
          <ArrowLeft className="h-4 w-4" /> Back to My Quizzes
        </Link>

        {query.isLoading ? (
          <Card className="p-8 text-sm text-on-surface-variant">Loading quiz analytics...</Card>
        ) : query.isError || !query.data ? (
          <ErrorState
            message={(query.error as Error | undefined)?.message ?? 'Analytics unavailable'}
            onRetry={() => void query.refetch()}
          />
        ) : (
          <>
            <div>
              <h1 className="font-headline text-2xl font-extrabold text-on-surface">
                {query.data.quizTitle} — Diagnostics
              </h1>
              <p className="text-sm text-on-surface-variant">
                Completion metrics and per-question item discrimination.
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-4">
              <Card className="rounded-2xl border-0 bg-surface-container-lowest p-5 shadow-sm">
                <div className="text-xs font-bold uppercase text-on-surface-variant">Attempts</div>
                <div className="mt-1 font-mono text-2xl font-extrabold">
                  {query.data.totalAttempts}
                </div>
              </Card>
              <Card className="rounded-2xl border-0 bg-surface-container-lowest p-5 shadow-sm">
                <div className="text-xs font-bold uppercase text-on-surface-variant">Avg Score</div>
                <div className="mt-1 font-mono text-2xl font-extrabold text-primary">
                  {query.data.averageScorePct}%
                </div>
              </Card>
              <Card className="rounded-2xl border-0 bg-surface-container-lowest p-5 shadow-sm">
                <div className="text-xs font-bold uppercase text-on-surface-variant">Pass Rate</div>
                <div className="mt-1 font-mono text-2xl font-extrabold text-secondary">
                  {query.data.passRatePct}%
                </div>
              </Card>
              <Card className="rounded-2xl border-0 bg-surface-container-lowest p-5 shadow-sm">
                <div className="text-xs font-bold uppercase text-on-surface-variant">Avg Duration</div>
                <div className="mt-1 font-mono text-2xl font-extrabold">
                  {query.data.averageDurationSec}s
                </div>
              </Card>
            </div>

            {query.data.questionStats.length === 0 ? (
              <EmptyState title="No question metrics yet" description="Add questions and collect attempts." />
            ) : (
              <Card className="rounded-2xl border-0 bg-surface-container-lowest p-6 shadow-sm">
                <h2 className="mb-4 font-headline text-base font-bold">Per-Question Correct Rate</h2>
                <div className="space-y-4">
                  {query.data.questionStats.map((qs, idx) => (
                    <div key={qs.questionId} className="space-y-1.5">
                      <div className="flex justify-between text-xs font-semibold">
                        <span className="line-clamp-1">
                          Q{idx + 1}: {qs.prompt} ({qs.answeredCount} responses)
                        </span>
                        <span className="font-mono text-primary">{qs.correctRatePct}%</span>
                      </div>
                      <div className="h-2.5 w-full overflow-hidden rounded-full bg-surface-container">
                        <div
                          className="h-full rounded-full bg-secondary"
                          style={{ width: `${qs.correctRatePct}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </Card>
            )}
          </>
        )}
      </div>
    </AppShell>
  );
}
