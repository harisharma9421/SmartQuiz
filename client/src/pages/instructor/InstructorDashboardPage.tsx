import { Link, useNavigate } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import { BarChart3, BookOpen, Database, Plus, Radio } from 'lucide-react';
import type { QuizSummaryDto } from '@quizpulse/shared';
import { AppShell } from '@/components/layout/AppShell';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState, ErrorState } from '@/components/ui/StateBoundary';
import { apiFetch } from '@/lib/api';

interface LiveSessionItem {
  id: string;
  pinCode: string;
  quizTitle: string;
  status: string;
  participantCount: number;
}

export function InstructorDashboardPage() {
  const navigate = useNavigate();

  const quizzesQuery = useQuery({
    queryKey: ['quizzes', 'mine'],
    queryFn: () => apiFetch<QuizSummaryDto[]>('/quizzes/mine'),
  });

  const sessionsQuery = useQuery({
    queryKey: ['sessions', 'mine'],
    queryFn: () => apiFetch<LiveSessionItem[]>('/sessions/mine'),
  });

  const hostMutation = useMutation({
    mutationFn: (quizId: string) =>
      apiFetch<{ pinCode: string }>('/sessions', {
        method: 'POST',
        body: JSON.stringify({ quizId }),
      }),
    onSuccess: (s) => navigate(`/live/${s.pinCode}`),
  });

  const quizzes = quizzesQuery.data ?? [];
  const publishedCount = quizzes.filter((q) => q.status === 'PUBLISHED').length;
  const totalPlays = quizzes.reduce((sum, q) => sum + q.attemptCount, 0);

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h1 className="font-headline text-2xl font-extrabold text-on-surface">
              Instructor Studio
            </h1>
            <p className="text-sm text-on-surface-variant">
              Author quizzes, curate your reusable question bank, and host live multiplayer rooms.
            </p>
          </div>
          <div className="flex gap-2">
            <Link to="/instructor/question-bank">
              <Button variant="outline">
                <Database className="h-4 w-4" /> Question Bank
              </Button>
            </Link>
            <Link to="/instructor/quizzes">
              <Button>
                <Plus className="h-4 w-4" /> Manage &amp; Create Quizzes
              </Button>
            </Link>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <Card className="rounded-2xl border-0 bg-surface-container-lowest p-5 shadow-sm">
            <div className="text-xs font-bold uppercase text-on-surface-variant">Total Quizzes</div>
            <div className="mt-1 font-mono text-2xl font-extrabold text-on-surface">
              {quizzes.length}
            </div>
            <p className="mt-1 text-xs text-primary">{publishedCount} published</p>
          </Card>
          <Card className="rounded-2xl border-0 bg-surface-container-lowest p-5 shadow-sm">
            <div className="text-xs font-bold uppercase text-on-surface-variant">Total Plays</div>
            <div className="mt-1 font-mono text-2xl font-extrabold text-secondary">{totalPlays}</div>
            <p className="mt-1 text-xs text-on-surface-variant">Across your quiz catalog</p>
          </Card>
          <Card className="rounded-2xl border-0 bg-surface-container-lowest p-5 shadow-sm">
            <div className="text-xs font-bold uppercase text-on-surface-variant">Hosted Rooms</div>
            <div className="mt-1 font-mono text-2xl font-extrabold text-tertiary">
              {sessionsQuery.data?.length ?? 0}
            </div>
            <p className="mt-1 text-xs text-on-surface-variant">Live Socket.IO arenas</p>
          </Card>
        </div>

        {quizzesQuery.isError ? (
          <ErrorState
            message={(quizzesQuery.error as Error).message}
            onRetry={() => void quizzesQuery.refetch()}
          />
        ) : quizzes.length === 0 ? (
          <EmptyState
            title="You haven't created a quiz yet"
            description="Launch the Quiz Builder to write questions or import from your Question Bank."
            actionLabel="Create First Quiz"
            onAction={() => navigate('/instructor/quizzes')}
          />
        ) : (
          <Card className="overflow-hidden rounded-2xl border-0 bg-surface-container-lowest shadow-sm">
            <div className="flex items-center justify-between border-b border-surface-container px-5 py-4">
              <h2 className="flex items-center gap-2 font-headline text-base font-bold">
                <BookOpen className="h-4 w-4 text-primary" /> Recent Quizzes
              </h2>
              <Link to="/instructor/quizzes" className="text-xs font-bold text-primary">
                View All →
              </Link>
            </div>
            <div className="divide-y divide-surface-container">
              {quizzes.slice(0, 5).map((q) => (
                <div
                  key={q.id}
                  className="flex flex-col justify-between gap-3 px-5 py-4 sm:flex-row sm:items-center"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-headline font-bold text-on-surface">{q.title}</span>
                      <Badge variant={q.status === 'PUBLISHED' ? 'success' : 'muted'}>
                        {q.status}
                      </Badge>
                    </div>
                    <p className="text-xs text-on-surface-variant">
                      {q.questionCount} questions · {q.totalPoints} pts · {q.attemptCount} attempts
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <Link to={`/instructor/quizzes/${q.id}/edit`}>
                      <Button variant="outline" size="sm">
                        Edit Questions
                      </Button>
                    </Link>
                    <Link to={`/instructor/quizzes/${q.id}/analytics`}>
                      <Button variant="ghost" size="sm">
                        <BarChart3 className="h-4 w-4" /> Analytics
                      </Button>
                    </Link>
                    {q.status === 'PUBLISHED' && (
                      <Button
                        variant="live"
                        size="sm"
                        disabled={hostMutation.isPending}
                        onClick={() => hostMutation.mutate(q.id)}
                      >
                        <Radio className="h-3.5 w-3.5" /> Host Live
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </Card>
        )}
      </div>
    </AppShell>
  );
}
