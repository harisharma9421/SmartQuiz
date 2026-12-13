import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Clock, Download, FileJson, Users } from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState, ErrorState } from '@/components/ui/StateBoundary';
import { apiFetch } from '@/lib/api';
import { triggerFileDownload } from '@/lib/question-bank-io';

interface InstructorQuizAnalytics {
  quizId: string;
  quizTitle: string;
  quizStatus?: string;
  difficulty?: string;
  passingScorePct?: number;
  totalAttempts: number;
  averageScorePct: number;
  passRatePct: number;
  averageDurationSec: number;
  scoreDistribution?: Array<{ bucket: string; count: number }>;
  questionStats: Array<{
    questionId: string;
    prompt: string;
    answeredCount: number;
    correctRatePct: number;
    avgTimeSpentSec?: number;
  }>;
  recentAttempts?: Array<{
    attemptId: string;
    displayName: string;
    username: string;
    scorePct: number;
    passed: boolean;
    durationSec: number;
    submittedAt: string;
  }>;
}

function getDifficultyTag(correctRatePct: number): { label: string; variant: 'success' | 'xp' | 'danger' } {
  if (correctRatePct >= 75) return { label: 'Easy', variant: 'success' };
  if (correctRatePct >= 45) return { label: 'Balanced', variant: 'xp' };
  return { label: 'Challenging', variant: 'danger' };
}

export function QuizAnalyticsPage() {
  const { id } = useParams<{ id: string }>();

  const query = useQuery({
    queryKey: ['analytics', 'instructor', id],
    queryFn: () => apiFetch<InstructorQuizAnalytics>(`/analytics/instructor/quizzes/${id}`),
    enabled: Boolean(id),
  });

  function exportJson() {
    if (!query.data) return;
    triggerFileDownload(
      `quiz-analytics-${query.data.quizId.slice(0, 8)}.json`,
      JSON.stringify(query.data, null, 2),
      'application/json',
    );
  }

  function exportCsv() {
    if (!query.data) return;
    const headers = ['QuestionIndex', 'Prompt', 'AnsweredCount', 'CorrectRatePct', 'AvgTimeSpentSec'];
    const rows = query.data.questionStats.map((q, idx) => [
      `Q${idx + 1}`,
      `"${q.prompt.replace(/"/g, '""')}"`,
      String(q.answeredCount),
      String(q.correctRatePct),
      String(q.avgTimeSpentSec ?? 0),
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\r\n');
    triggerFileDownload(
      `quiz-analytics-${query.data.quizId.slice(0, 8)}.csv`,
      csv,
      'text/csv;charset=utf-8',
    );
  }

  const data = query.data;
  const maxBucketCount = Math.max(
    1,
    ...(data?.scoreDistribution?.map((b) => b.count) ?? [1]),
  );

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            to="/instructor/quizzes"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-on-surface-variant hover:text-primary"
          >
            <ArrowLeft className="h-4 w-4" /> Back to My Quizzes
          </Link>

          {data && (
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={exportJson}>
                <FileJson className="h-4 w-4" /> Export JSON
              </Button>
              <Button variant="outline" size="sm" onClick={exportCsv}>
                <Download className="h-4 w-4" /> Export CSV
              </Button>
            </div>
          )}
        </div>

        {query.isLoading ? (
          <Card className="p-8 text-sm text-on-surface-variant">Loading quiz analytics...</Card>
        ) : query.isError || !data ? (
          <ErrorState
            message={(query.error as Error | undefined)?.message ?? 'Analytics unavailable'}
            onRetry={() => void query.refetch()}
          />
        ) : (
          <>
            <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
              <div>
                <div className="mb-1.5 flex flex-wrap items-center gap-2">
                  {data.quizStatus && (
                    <Badge variant={data.quizStatus === 'PUBLISHED' ? 'success' : 'muted'}>
                      {data.quizStatus}
                    </Badge>
                  )}
                  {data.difficulty && <Badge variant="xp">{data.difficulty}</Badge>}
                  {data.passingScorePct !== undefined && (
                    <Badge variant="brand">Pass threshold {data.passingScorePct}%</Badge>
                  )}
                </div>
                <h1 className="font-headline text-2xl font-extrabold text-on-surface">
                  {data.quizTitle} — Diagnostics
                </h1>
                <p className="text-sm text-on-surface-variant">
                  Completion metrics, score distribution, and per-question item discrimination.
                </p>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-4">
              <Card className="rounded-2xl border-0 bg-surface-container-lowest p-5 shadow-sm">
                <div className="text-xs font-bold uppercase text-on-surface-variant">Attempts</div>
                <div className="mt-1 font-mono text-2xl font-extrabold">{data.totalAttempts}</div>
              </Card>
              <Card className="rounded-2xl border-0 bg-surface-container-lowest p-5 shadow-sm">
                <div className="text-xs font-bold uppercase text-on-surface-variant">Avg Score</div>
                <div className="mt-1 font-mono text-2xl font-extrabold text-primary">
                  {data.averageScorePct}%
                </div>
              </Card>
              <Card className="rounded-2xl border-0 bg-surface-container-lowest p-5 shadow-sm">
                <div className="text-xs font-bold uppercase text-on-surface-variant">Pass Rate</div>
                <div className="mt-1 font-mono text-2xl font-extrabold text-secondary">
                  {data.passRatePct}%
                </div>
              </Card>
              <Card className="rounded-2xl border-0 bg-surface-container-lowest p-5 shadow-sm">
                <div className="text-xs font-bold uppercase text-on-surface-variant">Avg Duration</div>
                <div className="mt-1 font-mono text-2xl font-extrabold">
                  {data.averageDurationSec}s
                </div>
              </Card>
            </div>

            {data.scoreDistribution && data.scoreDistribution.length > 0 && (
              <Card className="rounded-2xl border-0 bg-surface-container-lowest p-6 shadow-sm">
                <h2 className="mb-4 font-headline text-base font-bold text-on-surface">
                  Score Distribution
                </h2>
                <div className="grid gap-3 sm:grid-cols-4">
                  {data.scoreDistribution.map((b) => (
                    <div key={b.bucket} className="rounded-xl bg-surface-container-low p-3.5">
                      <div className="flex items-center justify-between text-xs font-bold">
                        <span className="text-on-surface-variant">{b.bucket}</span>
                        <span className="font-mono text-primary">{b.count}</span>
                      </div>
                      <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-surface-container">
                        <div
                          className="h-full rounded-full bg-primary transition-all"
                          style={{
                            width: `${data.totalAttempts > 0 ? Math.round((b.count / maxBucketCount) * 100) : 0}%`,
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </Card>
            )}

            {data.questionStats.length === 0 ? (
              <EmptyState
                title="No question metrics yet"
                description="Add questions and collect attempts."
              />
            ) : (
              <Card className="rounded-2xl border-0 bg-surface-container-lowest p-6 shadow-sm">
                <h2 className="mb-4 font-headline text-base font-bold">Per-Question Correct Rate</h2>
                <div className="space-y-4">
                  {data.questionStats.map((qs, idx) => {
                    const tag = getDifficultyTag(qs.correctRatePct);
                    return (
                      <div key={qs.questionId} className="space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold">
                          <span className="line-clamp-1">
                            Q{idx + 1}: {qs.prompt} ({qs.answeredCount} responses)
                          </span>
                          <div className="flex items-center gap-2">
                            {qs.answeredCount > 0 && (
                              <Badge variant={tag.variant}>{tag.label}</Badge>
                            )}
                            {qs.avgTimeSpentSec !== undefined && qs.avgTimeSpentSec > 0 && (
                              <span className="inline-flex items-center gap-1 font-mono text-on-surface-variant">
                                <Clock className="h-3 w-3" /> {qs.avgTimeSpentSec}s avg
                              </span>
                            )}
                            <span className="font-mono text-primary">{qs.correctRatePct}%</span>
                          </div>
                        </div>
                        <div className="h-2.5 w-full overflow-hidden rounded-full bg-surface-container">
                          <div
                            className="h-full rounded-full bg-secondary"
                            style={{ width: `${qs.correctRatePct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </Card>
            )}

            {data.recentAttempts && data.recentAttempts.length > 0 && (
              <Card className="overflow-hidden rounded-2xl border-0 bg-surface-container-lowest shadow-sm">
                <div className="flex items-center justify-between border-b border-surface-container px-5 py-4">
                  <h2 className="flex items-center gap-2 font-headline text-base font-bold text-on-surface">
                    <Users className="h-4 w-4 text-primary" /> Recent Learner Attempts
                  </h2>
                </div>
                <table className="w-full text-left text-sm">
                  <thead className="bg-surface-container-low text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
                    <tr>
                      <th className="px-5 py-3">Learner</th>
                      <th className="px-5 py-3">Score</th>
                      <th className="px-5 py-3">Outcome</th>
                      <th className="px-5 py-3">Duration</th>
                      <th className="px-5 py-3 text-right">Submitted</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-surface-container">
                    {data.recentAttempts.map((att) => (
                      <tr key={att.attemptId} className="hover:bg-surface-container-low/40">
                        <td className="px-5 py-3">
                          <div className="font-semibold text-on-surface">{att.displayName}</div>
                          <div className="text-xs text-on-surface-variant">@{att.username}</div>
                        </td>
                        <td className="px-5 py-3 font-mono text-xs font-bold text-primary">
                          {att.scorePct}%
                        </td>
                        <td className="px-5 py-3">
                          <Badge variant={att.passed ? 'success' : 'muted'}>
                            {att.passed ? 'PASSED' : 'NEEDS REVIEW'}
                          </Badge>
                        </td>
                        <td className="px-5 py-3 font-mono text-xs">{att.durationSec}s</td>
                        <td className="px-5 py-3 text-right font-mono text-xs text-on-surface-variant">
                          {att.submittedAt.slice(0, 10)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Card>
            )}
          </>
        )}
      </div>
    </AppShell>
  );
}
