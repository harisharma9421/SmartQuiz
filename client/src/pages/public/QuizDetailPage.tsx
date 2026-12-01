import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import { ArrowLeft, Clock, Flag, Play, Radio, ShieldCheck, Users } from 'lucide-react';
import type { QuizSummaryDto } from '@quizpulse/shared';
import { AppShell } from '@/components/layout/AppShell';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { ErrorState } from '@/components/ui/StateBoundary';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { apiFetch } from '@/lib/api';
import { useAuthStore } from '@/store/auth.store';

export function QuizDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuthStore();
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState('Inaccurate or offensive content');
  const [reportDetails, setReportDetails] = useState('');
  const [reportSent, setReportSent] = useState(false);

  const quizQuery = useQuery({
    queryKey: ['quiz', id],
    queryFn: () => apiFetch<QuizSummaryDto>(`/quizzes/${id}`),
    enabled: Boolean(id),
  });

  const startMutation = useMutation({
    mutationFn: () => apiFetch<{ id: string }>(`/quizzes/${id}/attempts`, { method: 'POST' }),
    onSuccess: (attempt) => navigate(`/play/${attempt.id}`),
  });

  const hostMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ pinCode: string }>('/sessions', {
        method: 'POST',
        body: JSON.stringify({ quizId: id }),
      }),
    onSuccess: (session) => navigate(`/live/${session.pinCode}`),
  });

  const reportMutation = useMutation({
    mutationFn: () =>
      apiFetch('/reports', {
        method: 'POST',
        body: JSON.stringify({
          targetType: 'QUIZ',
          targetQuizId: id,
          reason: reportReason,
          details: reportDetails || undefined,
        }),
      }),
    onSuccess: () => {
      setReportSent(true);
      setReportOpen(false);
    },
  });

  const canHost = user?.role === 'INSTRUCTOR' || user?.role === 'ADMIN';

  const body = quizQuery.isLoading ? (
    <Card className="p-8">Loading quiz details...</Card>
  ) : quizQuery.isError || !quizQuery.data ? (
    <ErrorState
      message={(quizQuery.error as Error | undefined)?.message ?? 'Quiz not found'}
      onRetry={() => void quizQuery.refetch()}
    />
  ) : (
    <div className="mx-auto max-w-4xl space-y-6">
      <Link
        to="/explore"
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-on-surface-variant hover:text-primary"
      >
        <ArrowLeft className="h-4 w-4" /> Back to Explore
      </Link>

      <Card className="rounded-2xl border-0 bg-surface-container-lowest p-6 shadow-md sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="rounded-md bg-primary-fixed px-2.5 py-1 text-xs font-bold uppercase text-on-primary-fixed">
              {quizQuery.data.category.name}
            </span>
            <span className="rounded-md bg-secondary-fixed px-2.5 py-1 text-xs font-bold text-on-secondary-fixed">
              {quizQuery.data.difficulty}
            </span>
          </div>
          {user && (
            <button
              type="button"
              onClick={() => setReportOpen((o) => !o)}
              className="inline-flex items-center gap-1 text-xs font-semibold text-on-surface-variant hover:text-error"
            >
              <Flag className="h-3.5 w-3.5" /> Report Quiz
            </button>
          )}
        </div>

        <h1 className="mt-4 font-headline text-3xl font-extrabold text-on-surface">
          {quizQuery.data.title}
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-on-surface-variant">
          {quizQuery.data.description || 'Server-authoritative quiz assessment.'}
        </p>

        <div className="mt-6 grid grid-cols-2 gap-4 rounded-xl bg-surface-container-low p-4 sm:grid-cols-4">
          <div>
            <span className="text-xs text-on-surface-variant">Questions</span>
            <p className="font-mono text-lg font-bold text-on-surface">{quizQuery.data.questionCount}</p>
          </div>
          <div>
            <span className="text-xs text-on-surface-variant">Total Points</span>
            <p className="font-mono text-lg font-bold text-on-surface">{quizQuery.data.totalPoints}</p>
          </div>
          <div>
            <span className="flex items-center gap-1 text-xs text-on-surface-variant">
              <Clock className="h-3.5 w-3.5" /> Time Limit
            </span>
            <p className="font-mono text-lg font-bold text-on-surface">
              {quizQuery.data.timeLimitSec ? `${Math.ceil(quizQuery.data.timeLimitSec / 60)} min` : 'Untimed'}
            </p>
          </div>
          <div>
            <span className="flex items-center gap-1 text-xs text-on-surface-variant">
              <Users className="h-3.5 w-3.5" /> Passing Score
            </span>
            <p className="font-mono text-lg font-bold text-primary">{quizQuery.data.passingScorePct}%</p>
          </div>
        </div>

        {(startMutation.isError || hostMutation.isError) && (
          <Alert variant="error" className="mt-4">
            {((startMutation.error || hostMutation.error) as Error).message}
          </Alert>
        )}

        {reportSent && (
          <Alert variant="success" className="mt-4">
            Thank you. Your content report has been queued for Admin review.
          </Alert>
        )}

        <div className="mt-6 flex flex-wrap gap-3">
          <Button
            size="lg"
            disabled={startMutation.isPending}
            onClick={() => (user ? startMutation.mutate() : navigate('/login'))}
          >
            <Play className="h-4 w-4" />
            {startMutation.isPending ? 'Starting...' : 'Start Self-Paced Quiz'}
          </Button>

          {canHost && (
            <Button
              variant="live"
              size="lg"
              disabled={hostMutation.isPending}
              onClick={() => hostMutation.mutate()}
            >
              <Radio className="h-4 w-4" />
              {hostMutation.isPending ? 'Creating Room...' : 'Host Live Multiplayer'}
            </Button>
          )}
        </div>

        <p className="mt-4 flex items-center gap-1.5 text-xs text-on-surface-variant">
          <ShieldCheck className="h-4 w-4 text-secondary" />
          Created by {quizQuery.data.creator.displayName} (@{quizQuery.data.creator.username}) ·
          Correct answers stay hidden until final submission.
        </p>
      </Card>

      {reportOpen && (
        <Card className="rounded-2xl border-0 bg-surface-container-lowest shadow-md">
          <CardHeader>
            <CardTitle className="text-base">Report Content Violation</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <input
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              className="w-full rounded-xl bg-surface-container-low px-3 py-2 text-sm"
              placeholder="Reason summary"
            />
            <textarea
              value={reportDetails}
              onChange={(e) => setReportDetails(e.target.value)}
              rows={3}
              className="w-full rounded-xl bg-surface-container-low px-3 py-2 text-sm"
              placeholder="Optional details for moderation team..."
            />
            <div className="flex gap-2">
              <Button size="sm" onClick={() => reportMutation.mutate()} disabled={reportMutation.isPending}>
                Submit Report
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setReportOpen(false)}>
                Cancel
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );

  return user ? (
    <AppShell>{body}</AppShell>
  ) : (
    <div className="min-h-screen bg-surface p-6">
      <div className="mx-auto mb-4 flex max-w-4xl justify-end">
        <ThemeToggle />
      </div>
      {body}
    </div>
  );
}
