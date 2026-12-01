import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Archive, BarChart3, Edit3, Plus, Radio, Rocket, Trash2 } from 'lucide-react';
import type { Difficulty, QuizSummaryDto } from '@quizpulse/shared';
import { AppShell } from '@/components/layout/AppShell';
import { Alert } from '@/components/ui/Alert';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { EmptyState, ErrorState } from '@/components/ui/StateBoundary';
import { apiFetch } from '@/lib/api';

interface CategoryItem {
  id: string;
  name: string;
}

export function InstructorQuizzesPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [createOpen, setCreateOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [difficulty, setDifficulty] = useState<Difficulty>('MEDIUM');
  const [timeLimitMin, setTimeLimitMin] = useState('10');
  const [formError, setFormError] = useState<string | null>(null);

  const categoriesQuery = useQuery({
    queryKey: ['categories'],
    queryFn: () => apiFetch<CategoryItem[]>('/categories'),
  });

  const quizzesQuery = useQuery({
    queryKey: ['quizzes', 'mine'],
    queryFn: () => apiFetch<QuizSummaryDto[]>('/quizzes/mine'),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      apiFetch<QuizSummaryDto>('/quizzes', {
        method: 'POST',
        body: JSON.stringify({
          title,
          description: description || null,
          categoryId: categoryId || categoriesQuery.data?.[0]?.id,
          difficulty,
          timeLimitSec: Number(timeLimitMin) > 0 ? Number(timeLimitMin) * 60 : null,
        }),
      }),
    onSuccess: (created) => {
      void queryClient.invalidateQueries({ queryKey: ['quizzes', 'mine'] });
      navigate(`/instructor/quizzes/${created.id}/edit`);
    },
    onError: (err: Error) => setFormError(err.message),
  });

  const publishMutation = useMutation({
    mutationFn: (quizId: string) => apiFetch(`/quizzes/${quizId}/publish`, { method: 'POST' }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['quizzes', 'mine'] }),
  });

  const archiveMutation = useMutation({
    mutationFn: (quizId: string) => apiFetch(`/quizzes/${quizId}/archive`, { method: 'POST' }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['quizzes', 'mine'] }),
  });

  const deleteMutation = useMutation({
    mutationFn: (quizId: string) => apiFetch(`/quizzes/${quizId}`, { method: 'DELETE' }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['quizzes', 'mine'] }),
  });

  const hostMutation = useMutation({
    mutationFn: (quizId: string) =>
      apiFetch<{ pinCode: string }>('/sessions', {
        method: 'POST',
        body: JSON.stringify({ quizId }),
      }),
    onSuccess: (s) => navigate(`/live/${s.pinCode}`),
  });

  function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    if (title.trim().length < 3) {
      setFormError('Title must be at least 3 characters');
      return;
    }
    createMutation.mutate();
  }

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h1 className="font-headline text-2xl font-extrabold text-on-surface">My Quizzes</h1>
            <p className="text-sm text-on-surface-variant">
              Create drafts, build questions, publish, and host live sessions.
            </p>
          </div>
          <Button onClick={() => setCreateOpen((o) => !o)}>
            <Plus className="h-4 w-4" /> New Quiz
          </Button>
        </div>

        {createOpen && (
          <Card className="rounded-2xl border-0 bg-surface-container-lowest p-6 shadow-md">
            <h2 className="mb-4 font-headline text-lg font-bold">Create New Quiz</h2>
            <form onSubmit={handleCreate} className="grid gap-4 sm:grid-cols-2">
              {formError && <Alert variant="error" className="sm:col-span-2">{formError}</Alert>}
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-bold uppercase text-on-surface-variant">
                  Quiz Title
                </label>
                <Input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="TypeScript & Node.js Mastery"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-bold uppercase text-on-surface-variant">
                  Description
                </label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-3 py-2 text-sm text-on-surface placeholder:text-on-surface-variant/70"
                  placeholder="Topics covered, learning objectives..."
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold uppercase text-on-surface-variant">
                  Category
                </label>
                <select
                  value={categoryId || categoriesQuery.data?.[0]?.id || ''}
                  onChange={(e) => setCategoryId(e.target.value)}
                  className="h-10 w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-3 text-sm text-on-surface"
                >
                  {categoriesQuery.data?.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-bold uppercase text-on-surface-variant">
                    Difficulty
                  </label>
                  <select
                    value={difficulty}
                    onChange={(e) => setDifficulty(e.target.value as Difficulty)}
                    className="h-10 w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-3 text-sm text-on-surface"
                  >
                    <option value="EASY">Easy</option>
                    <option value="MEDIUM">Medium</option>
                    <option value="HARD">Hard</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold uppercase text-on-surface-variant">
                    Timer (Min)
                  </label>
                  <Input
                    type="number"
                    min="0"
                    value={timeLimitMin}
                    onChange={(e) => setTimeLimitMin(e.target.value)}
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 sm:col-span-2">
                <Button type="button" variant="ghost" onClick={() => setCreateOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={createMutation.isPending}>
                  {createMutation.isPending ? 'Creating...' : 'Create & Open Builder'}
                </Button>
              </div>
            </form>
          </Card>
        )}

        {(publishMutation.isError || deleteMutation.isError) && (
          <Alert variant="error">
            {((publishMutation.error || deleteMutation.error) as Error).message}
          </Alert>
        )}

        {quizzesQuery.isError ? (
          <ErrorState
            message={(quizzesQuery.error as Error).message}
            onRetry={() => void quizzesQuery.refetch()}
          />
        ) : !quizzesQuery.data || quizzesQuery.data.length === 0 ? (
          <EmptyState
            title="No quizzes created yet"
            description="Click 'New Quiz' above to open the Split-Pane Quiz & Question Builder."
          />
        ) : (
          <div className="grid gap-4">
            {quizzesQuery.data.map((quiz) => (
              <Card
                key={quiz.id}
                className="flex flex-col justify-between gap-4 rounded-2xl border-0 bg-surface-container-lowest p-5 shadow-sm sm:flex-row sm:items-center"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-headline text-lg font-bold text-on-surface">{quiz.title}</h3>
                    <Badge
                      variant={
                        quiz.status === 'PUBLISHED'
                          ? 'success'
                          : quiz.status === 'ARCHIVED'
                            ? 'muted'
                            : 'xp'
                      }
                    >
                      {quiz.status}
                    </Badge>
                  </div>
                  <p className="mt-1 text-xs text-on-surface-variant">
                    {quiz.category.name} · {quiz.difficulty} · {quiz.questionCount} questions ·{' '}
                    {quiz.attemptCount} attempts
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  <Link to={`/instructor/quizzes/${quiz.id}/edit`}>
                    <Button variant="outline" size="sm">
                      <Edit3 className="h-3.5 w-3.5" /> Builder
                    </Button>
                  </Link>
                  <Link to={`/instructor/quizzes/${quiz.id}/analytics`}>
                    <Button variant="ghost" size="sm">
                      <BarChart3 className="h-3.5 w-3.5" /> Stats
                    </Button>
                  </Link>
                  {quiz.status === 'DRAFT' && (
                    <Button size="sm" onClick={() => publishMutation.mutate(quiz.id)}>
                      <Rocket className="h-3.5 w-3.5" /> Publish
                    </Button>
                  )}
                  {quiz.status === 'PUBLISHED' && (
                    <>
                      <Button variant="live" size="sm" onClick={() => hostMutation.mutate(quiz.id)}>
                        <Radio className="h-3.5 w-3.5" /> Host Live
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => archiveMutation.mutate(quiz.id)}
                      >
                        <Archive className="h-3.5 w-3.5" /> Archive
                      </Button>
                    </>
                  )}
                  {quiz.attemptCount === 0 && (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-error hover:bg-error-container"
                      onClick={() => deleteMutation.mutate(quiz.id)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  )}
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
