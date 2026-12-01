import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, CheckCircle2, Sparkles, XCircle } from 'lucide-react';
import type { AttemptReviewDto } from '@quizpulse/shared';
import { AppShell } from '@/components/layout/AppShell';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { ErrorState } from '@/components/ui/StateBoundary';
import { apiFetch } from '@/lib/api';

export function AttemptReviewPage() {
  const { attemptId } = useParams<{ attemptId: string }>();

  const reviewQuery = useQuery({
    queryKey: ['attempt', 'review', attemptId],
    queryFn: () => apiFetch<AttemptReviewDto>(`/attempts/${attemptId}/review`),
    enabled: Boolean(attemptId),
  });

  return (
    <AppShell>
      {reviewQuery.isLoading ? (
        <Card className="p-8 text-center text-sm text-on-surface-variant">Loading review...</Card>
      ) : reviewQuery.isError || !reviewQuery.data ? (
        <ErrorState
          message={(reviewQuery.error as Error | undefined)?.message ?? 'Review unavailable'}
          onRetry={() => void reviewQuery.refetch()}
        />
      ) : (
        <div className="mx-auto max-w-4xl space-y-6">
          <Link
            to="/attempts"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-on-surface-variant hover:text-primary"
          >
            <ArrowLeft className="h-4 w-4" /> Back to My Attempts
          </Link>

          {/* Summary Hero */}
          <Card className="rounded-2xl border-0 bg-surface-container-lowest p-6 shadow-md sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <Badge variant={reviewQuery.data.passed ? 'success' : 'danger'}>
                  {reviewQuery.data.passed ? 'PASSED' : 'NEEDS PRACTICE'}
                </Badge>
                <h1 className="mt-2 font-headline text-2xl font-extrabold text-on-surface">
                  {reviewQuery.data.quizTitle}
                </h1>
                <p className="text-xs text-on-surface-variant">{reviewQuery.data.categoryName}</p>
              </div>
              <div className="flex items-center gap-2 rounded-2xl bg-tertiary-fixed px-4 py-2 font-mono text-sm font-bold text-on-tertiary-fixed">
                <Sparkles className="h-4 w-4 text-tertiary" />+{reviewQuery.data.xpAwarded} XP Earned
              </div>
            </div>

            <div className="mt-6 grid grid-cols-2 gap-4 rounded-xl bg-surface-container-low p-4 sm:grid-cols-4">
              <div>
                <span className="text-xs text-on-surface-variant">Final Score</span>
                <p className="font-mono text-xl font-extrabold text-on-surface">
                  {reviewQuery.data.score} / {reviewQuery.data.maxScore}
                </p>
              </div>
              <div>
                <span className="text-xs text-on-surface-variant">Accuracy</span>
                <p className="font-mono text-xl font-extrabold text-primary">
                  {reviewQuery.data.accuracyPct}%
                </p>
              </div>
              <div>
                <span className="text-xs text-on-surface-variant">Correct</span>
                <p className="font-mono text-xl font-extrabold text-secondary">
                  {reviewQuery.data.correctCount} / {reviewQuery.data.totalQuestions}
                </p>
              </div>
              <div>
                <span className="text-xs text-on-surface-variant">Duration</span>
                <p className="font-mono text-xl font-extrabold text-on-surface">
                  {reviewQuery.data.durationSec ?? 0}s
                </p>
              </div>
            </div>
          </Card>

          {/* Question Breakdown */}
          <div className="space-y-4">
            {reviewQuery.data.items.map((item, idx) => (
              <Card key={item.questionId} className="rounded-2xl border-0 bg-surface-container-lowest p-6 shadow-sm">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-surface-container px-2 py-0.5 font-mono text-xs font-bold text-primary">
                      Q{idx + 1}
                    </span>
                    <h3 className="font-headline text-base font-bold text-on-surface">{item.prompt}</h3>
                  </div>
                  <span
                    className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold ${
                      item.isCorrect
                        ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-200'
                        : 'bg-error-container text-on-error-container'
                    }`}
                  >
                    {item.isCorrect ? (
                      <>
                        <CheckCircle2 className="h-3.5 w-3.5" /> +{item.pointsAwarded} pts
                      </>
                    ) : (
                      <>
                        <XCircle className="h-3.5 w-3.5" /> 0 pts
                      </>
                    )}
                  </span>
                </div>

                <div className="mt-4 space-y-2">
                  {item.options.map((opt) => {
                    const wasSelected = item.selectedOptionIds.includes(opt.id);
                    return (
                      <div
                        key={opt.id}
                        className={`flex items-center justify-between rounded-xl px-4 py-2.5 text-sm ${
                          opt.isCorrect
                            ? 'bg-emerald-50 font-semibold text-emerald-900 ring-1 ring-emerald-300 dark:bg-emerald-950/50 dark:text-emerald-100 dark:ring-emerald-700'
                            : wasSelected
                              ? 'bg-error-container/50 text-on-error-container ring-1 ring-error/40'
                              : 'bg-surface-container-low text-on-surface-variant'
                        }`}
                      >
                        <span>{opt.label}</span>
                        <span className="text-xs font-bold">
                          {opt.isCorrect ? 'Correct Answer' : wasSelected ? 'Your Choice' : ''}
                        </span>
                      </div>
                    );
                  })}
                </div>

                {reviewQuery.data.showExplanations && item.explanation && (
                  <div className="mt-4 rounded-xl bg-surface-container-low p-4 text-xs leading-relaxed text-on-surface-variant">
                    <strong className="text-on-surface">Scholar Explanation: </strong>
                    {item.explanation}
                  </div>
                )}
              </Card>
            ))}
          </div>
        </div>
      )}
    </AppShell>
  );
}
