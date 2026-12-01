import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Plus, Search, Trash2 } from 'lucide-react';
import type { Difficulty, QuestionBankItemDto, QuestionType } from '@quizpulse/shared';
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

export function QuestionBankPage() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [type, setType] = useState<QuestionType>('MCQ');
  const [difficulty, setDifficulty] = useState<Difficulty>('MEDIUM');
  const [categoryId, setCategoryId] = useState('');
  const [prompt, setPrompt] = useState('');
  const [explanation, setExplanation] = useState('');
  const [options, setOptions] = useState([
    { label: '', isCorrect: true },
    { label: '', isCorrect: false },
    { label: '', isCorrect: false },
    { label: '', isCorrect: false },
  ]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const categoriesQuery = useQuery({
    queryKey: ['categories'],
    queryFn: () => apiFetch<CategoryItem[]>('/categories'),
  });

  const bankQuery = useQuery({
    queryKey: ['question-bank', search],
    queryFn: () =>
      apiFetch<QuestionBankItemDto[]>(
        search.trim() ? `/question-bank?q=${encodeURIComponent(search.trim())}` : '/question-bank',
      ),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      apiFetch('/question-bank', {
        method: 'POST',
        body: JSON.stringify({
          categoryId: categoryId || categoriesQuery.data?.[0]?.id,
          type,
          difficulty,
          prompt,
          explanation: explanation || null,
          points: 100,
          timeLimitSec: 30,
          options,
        }),
      }),
    onSuccess: () => {
      setFormOpen(false);
      setPrompt('');
      setExplanation('');
      setErrorMsg(null);
      void queryClient.invalidateQueries({ queryKey: ['question-bank'] });
    },
    onError: (err: Error) => setErrorMsg(err.message),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/question-bank/${id}`, { method: 'DELETE' }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['question-bank'] }),
  });

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h1 className="font-headline text-2xl font-extrabold text-on-surface">
              Reusable Question Bank
            </h1>
            <p className="text-sm text-on-surface-variant">
              Store modular questions and import them directly into any quiz draft.
            </p>
          </div>
          <div className="flex gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-on-surface-variant" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search bank prompts..."
                className="pl-9"
              />
            </div>
            <Button onClick={() => setFormOpen((o) => !o)}>
              <Plus className="h-4 w-4" /> Add Bank Question
            </Button>
          </div>
        </div>

        {formOpen && (
          <Card className="space-y-4 rounded-2xl border-0 bg-surface-container-lowest p-6 shadow-md">
            <h2 className="font-headline text-lg font-bold">New Bank Item</h2>
            {errorMsg && <Alert variant="error">{errorMsg}</Alert>}
            <div className="grid gap-3 sm:grid-cols-3">
              <select
                value={categoryId || categoriesQuery.data?.[0]?.id || ''}
                onChange={(e) => setCategoryId(e.target.value)}
                className="h-10 rounded-lg border border-outline-variant bg-surface-container-lowest px-3 text-sm text-on-surface"
              >
                {categoriesQuery.data?.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <select
                value={type}
                onChange={(e) => {
                  const next = e.target.value as QuestionType;
                  setType(next);
                  if (next === 'TRUE_FALSE') {
                    setOptions([
                      { label: 'True', isCorrect: true },
                      { label: 'False', isCorrect: false },
                    ]);
                  }
                }}
                className="h-10 rounded-lg border border-outline-variant bg-surface-container-lowest px-3 text-sm text-on-surface"
              >
                <option value="MCQ">MCQ</option>
                <option value="MULTI_SELECT">Multi-Select</option>
                <option value="TRUE_FALSE">True / False</option>
              </select>
              <select
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value as Difficulty)}
                className="h-10 rounded-lg border border-outline-variant bg-surface-container-lowest px-3 text-sm text-on-surface"
              >
                <option value="EASY">Easy</option>
                <option value="MEDIUM">Medium</option>
                <option value="HARD">Hard</option>
              </select>
            </div>

            <textarea
              rows={2}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Enter reusable question prompt..."
              className="w-full rounded-xl bg-surface-container-low p-3 text-sm"
            />

            <div className="space-y-2">
              {options.map((opt, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setOptions((prev) =>
                        prev.map((o, i) =>
                          type === 'MULTI_SELECT'
                            ? i === idx
                              ? { ...o, isCorrect: !o.isCorrect }
                              : o
                            : { ...o, isCorrect: i === idx },
                        ),
                      )
                    }
                    className={`flex h-8 w-8 items-center justify-center rounded-lg text-xs font-bold ${
                      opt.isCorrect ? 'bg-emerald-600 text-white' : 'bg-surface-container'
                    }`}
                  >
                    {opt.isCorrect ? <Check className="h-4 w-4" /> : String.fromCharCode(65 + idx)}
                  </button>
                  <Input
                    value={opt.label}
                    onChange={(e) =>
                      setOptions((prev) =>
                        prev.map((o, i) => (i === idx ? { ...o, label: e.target.value } : o)),
                      )
                    }
                    placeholder={`Option ${idx + 1}`}
                  />
                </div>
              ))}
            </div>

            <Input
              value={explanation}
              onChange={(e) => setExplanation(e.target.value)}
              placeholder="Optional explanation..."
            />

            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setFormOpen(false)}>
                Cancel
              </Button>
              <Button onClick={() => createMutation.mutate()} disabled={createMutation.isPending}>
                Save to Bank
              </Button>
            </div>
          </Card>
        )}

        {bankQuery.isError ? (
          <ErrorState
            message={(bankQuery.error as Error).message}
            onRetry={() => void bankQuery.refetch()}
          />
        ) : !bankQuery.data || bankQuery.data.length === 0 ? (
          <EmptyState
            title="Your Question Bank is empty"
            description="Create reusable questions once and import them across multiple quizzes."
          />
        ) : (
          <div className="grid gap-4">
            {bankQuery.data.map((item) => (
              <Card
                key={item.id}
                className="flex items-start justify-between gap-4 rounded-2xl border-0 bg-surface-container-lowest p-5 shadow-sm"
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="brand">{item.categoryName}</Badge>
                    <Badge variant="live">{item.type}</Badge>
                    <Badge variant="xp">{item.difficulty}</Badge>
                  </div>
                  <p className="font-headline text-base font-bold text-on-surface">{item.prompt}</p>
                  <p className="text-xs text-on-surface-variant">
                    {item.options.length} options · {item.defaultPoints} pts ·{' '}
                    {item.defaultTimeLimitSec}s
                  </p>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-error hover:bg-error-container"
                  onClick={() => deleteMutation.mutate(item.id)}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </Card>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
