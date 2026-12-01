import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Clock,
  Flag,
  HelpCircle,
  LogOut,
  Send,
  Type,
} from 'lucide-react';
import type { ActiveAttemptDto } from '@quizpulse/shared';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { ErrorState } from '@/components/ui/StateBoundary';
import { apiFetch } from '@/lib/api';

function formatCountdown(totalSec: number): string {
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function SelfPacedPlayerPage() {
  const { attemptId } = useParams<{ attemptId: string }>();
  const navigate = useNavigate();

  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedMap, setSelectedMap] = useState<Record<string, string[]>>({});
  const [flaggedSet, setFlaggedSet] = useState<Set<string>>(new Set());
  const [remainingSec, setRemainingSec] = useState<number | null>(null);
  const [largeText, setLargeText] = useState(false);
  const [confirmSubmitOpen, setConfirmSubmitOpen] = useState(false);

  const attemptQuery = useQuery({
    queryKey: ['attempt', 'active', attemptId],
    queryFn: () => apiFetch<ActiveAttemptDto>(`/attempts/${attemptId}`),
    enabled: Boolean(attemptId),
    retry: false,
  });

  useEffect(() => {
    if (attemptQuery.data) {
      setSelectedMap(attemptQuery.data.savedAnswers ?? {});
      setRemainingSec(attemptQuery.data.remainingSec);
    }
  }, [attemptQuery.data]);

  const saveAnswerMutation = useMutation({
    mutationFn: (payload: { questionId: string; selectedOptionIds: string[] }) =>
      apiFetch(`/attempts/${attemptId}/answers`, {
        method: 'PUT',
        body: JSON.stringify({ ...payload, timeSpentSec: 5 }),
      }),
  });

  const submitAttemptMutation = useMutation({
    mutationFn: () => apiFetch(`/attempts/${attemptId}/submit`, { method: 'POST' }),
    onSuccess: () => navigate(`/attempts/${attemptId}/review`, { replace: true }),
  });

  // Server-synced countdown tick
  useEffect(() => {
    if (remainingSec === null) return;
    if (remainingSec <= 0) {
      submitAttemptMutation.mutate();
      return;
    }
    const id = window.setInterval(() => {
      setRemainingSec((prev) => (prev !== null && prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, [remainingSec]);

  if (attemptQuery.isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-surface text-sm text-on-surface-variant">
        Loading distraction-free quiz arena...
      </div>
    );
  }

  if (attemptQuery.isError || !attemptQuery.data) {
    return (
      <div className="mx-auto max-w-xl p-8">
        <ErrorState
          message={(attemptQuery.error as Error | undefined)?.message ?? 'Attempt not found'}
          onRetry={() => navigate('/dashboard')}
        />
      </div>
    );
  }

  const attempt = attemptQuery.data;
  const currentQuestion = attempt.questions[currentIndex];
  const selectedIds = currentQuestion ? selectedMap[currentQuestion.id] ?? [] : [];
  const answeredCount = Object.values(selectedMap).filter((arr) => arr.length > 0).length;
  const progressPct = Math.round(((currentIndex + 1) / attempt.questions.length) * 100);

  function toggleOption(optionId: string) {
    if (!currentQuestion) return;
    const isMulti = currentQuestion.type === 'MULTI_SELECT';
    const current = selectedMap[currentQuestion.id] ?? [];
    const next = isMulti
      ? current.includes(optionId)
        ? current.filter((id) => id !== optionId)
        : [...current, optionId]
      : [optionId];

    setSelectedMap((prev) => ({ ...prev, [currentQuestion.id]: next }));
    if (next.length > 0) {
      saveAnswerMutation.mutate({ questionId: currentQuestion.id, selectedOptionIds: next });
    }
  }

  function toggleFlag() {
    if (!currentQuestion) return;
    setFlaggedSet((prev) => {
      const next = new Set(prev);
      if (next.has(currentQuestion.id)) next.delete(currentQuestion.id);
      else next.add(currentQuestion.id);
      return next;
    });
  }

  const letters = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];

  return (
    <div className="flex min-h-screen flex-col justify-between bg-surface font-body text-on-surface">
      {/* Top Distraction-Free Header matching STU-03 */}
      <header className="sticky top-0 z-40 w-full bg-surface/90 shadow-[0_1px_8px_rgba(0,0,0,0.04)] backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4 sm:px-8">
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-surface-container-high text-primary">
              <HelpCircle className="h-5 w-5" />
            </div>
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-widest text-on-surface-variant">
                QuizPulse Arena
              </div>
              <div className="font-headline text-sm font-bold text-on-surface">
                Distraction-Free Mode
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-label="Flag question"
              onClick={toggleFlag}
              className={`flex h-9 w-9 items-center justify-center rounded-lg transition-colors ${
                currentQuestion && flaggedSet.has(currentQuestion.id)
                  ? 'bg-tertiary-fixed text-on-tertiary-fixed'
                  : 'bg-surface-container text-on-surface-variant hover:bg-surface-container-high'
              }`}
            >
              <Flag className="h-4 w-4" />
            </button>
            <button
              type="button"
              aria-label="Toggle text size"
              onClick={() => setLargeText((v) => !v)}
              className="flex h-9 w-9 items-center justify-center rounded-lg bg-surface-container text-on-surface-variant hover:bg-surface-container-high"
            >
              <Type className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => navigate('/dashboard')}
              className="inline-flex items-center gap-1.5 rounded-xl bg-surface-container px-3.5 py-2 text-xs font-semibold text-on-surface hover:bg-surface-container-high"
            >
              <span>Exit</span>
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col justify-center px-4 pb-24 pt-6 sm:px-8">
        {/* Exam Control Bar matching STU-03 */}
        <div className="mb-6 rounded-2xl bg-surface-container-lowest/95 px-6 py-4 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-headline text-sm font-bold text-on-surface">
                  {attempt.quizTitle}
                </h1>
                <span className="rounded-full bg-secondary-fixed px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-on-secondary-fixed">
                  Self-Paced
                </span>
              </div>
              <p className="text-xs text-on-surface-variant">
                {answeredCount} of {attempt.totalQuestions} answered
              </p>
            </div>

            <div className="min-w-[190px] max-w-xs flex-1">
              <div className="mb-1.5 flex items-center justify-between text-xs">
                <span className="font-semibold">
                  Question {currentIndex + 1} of {attempt.questions.length}
                </span>
                <span className="rounded-full bg-primary-fixed px-2 py-0.5 text-[11px] font-bold text-on-primary-fixed">
                  {progressPct}%
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-surface-container">
                <div
                  className="h-full rounded-full bg-primary transition-all duration-300"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>

            {remainingSec !== null && (
              <div
                className={`flex items-center gap-2 rounded-xl px-3 py-1.5 font-mono text-sm font-bold ${
                  remainingSec <= 60
                    ? 'animate-pulse bg-error-container text-on-error-container'
                    : 'bg-tertiary-fixed text-on-tertiary-fixed'
                }`}
              >
                <Clock className="h-4 w-4" />
                <span>{formatCountdown(remainingSec)}</span>
              </div>
            )}
          </div>
        </div>

        {saveAnswerMutation.isError && (
          <Alert variant="error" className="mb-4">
            {(saveAnswerMutation.error as Error).message}
          </Alert>
        )}

        {currentQuestion && (
          <div className="flex flex-col gap-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-primary-fixed px-3 py-1 text-xs font-semibold text-on-primary-fixed">
                  <span className="h-1.5 w-1.5 rounded-full bg-primary" />
                  {currentQuestion.type.replace('_', ' ')} · {currentQuestion.points} pts
                </span>
              </div>
              {currentQuestion.type === 'MULTI_SELECT' && (
                <span className="text-xs font-semibold text-secondary">
                  Select all matching choices
                </span>
              )}
            </div>

            {/* Core Question Card */}
            <div className="rounded-2xl bg-surface-container-lowest p-7 shadow-sm lg:p-8">
              <div className="mb-3 text-xs font-bold uppercase tracking-widest text-on-surface-variant">
                Question Prompt #{String(currentIndex + 1).padStart(2, '0')}
              </div>
              <h2
                className={`font-headline font-bold leading-relaxed text-on-surface ${
                  largeText ? 'text-xl lg:text-2xl' : 'text-lg lg:text-xl'
                }`}
              >
                {currentQuestion.prompt}
              </h2>
            </div>

            {/* 2x2 Interactive Answer Matrix matching STU-03 */}
            <div
              className="grid grid-cols-1 gap-4 md:grid-cols-2"
              role={currentQuestion.type === 'MULTI_SELECT' ? 'group' : 'radiogroup'}
            >
              {currentQuestion.options.map((opt, idx) => {
                const isSelected = selectedIds.includes(opt.id);
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-checked={isSelected}
                    role={currentQuestion.type === 'MULTI_SELECT' ? 'checkbox' : 'radio'}
                    onClick={() => toggleOption(opt.id)}
                    className={`relative flex cursor-pointer items-start gap-4 rounded-xl p-5 text-left transition-all ${
                      isSelected
                        ? 'bg-surface-container-low shadow-md ring-2 ring-primary'
                        : 'bg-surface-container-lowest shadow-sm hover:bg-surface-container-low'
                    }`}
                  >
                    <div
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg font-headline text-sm font-bold ${
                        isSelected
                          ? 'bg-primary text-on-primary shadow-sm'
                          : 'bg-surface-container text-on-surface-variant'
                      }`}
                    >
                      {letters[idx] ?? idx + 1}
                    </div>
                    <div
                      className={`flex-1 pt-0.5 leading-relaxed ${
                        largeText ? 'text-base' : 'text-sm'
                      } ${isSelected ? 'font-semibold text-on-surface' : 'text-on-surface'}`}
                    >
                      {opt.label}
                    </div>
                    {isSelected && (
                      <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary text-on-primary">
                        <Check className="h-3.5 w-3.5" />
                      </div>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Question Matrix Navigator matching STU-03 */}
            <div className="flex flex-col items-center justify-between gap-4 rounded-2xl bg-surface-container-lowest p-5 shadow-sm md:flex-row">
              <button
                type="button"
                onClick={toggleFlag}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
                  flaggedSet.has(currentQuestion.id)
                    ? 'bg-tertiary-fixed text-on-tertiary-fixed'
                    : 'bg-surface-container text-on-surface-variant hover:bg-tertiary-fixed'
                }`}
              >
                <Flag className="h-3.5 w-3.5 text-tertiary" />
                <span>{flaggedSet.has(currentQuestion.id) ? 'Flagged' : 'Flag for Review'}</span>
              </button>

              <div className="flex max-w-full flex-wrap items-center justify-center gap-1.5">
                {attempt.questions.map((q, idx) => {
                  const isCurrent = idx === currentIndex;
                  const isAnswered = (selectedMap[q.id]?.length ?? 0) > 0;
                  const isFlagged = flaggedSet.has(q.id);
                  return (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => setCurrentIndex(idx)}
                      className={`relative flex h-8 w-8 items-center justify-center rounded-lg font-headline text-xs font-bold transition-all ${
                        isCurrent
                          ? 'scale-105 bg-primary text-on-primary shadow-md'
                          : isFlagged
                            ? 'bg-tertiary-fixed text-on-tertiary-fixed'
                            : isAnswered
                              ? 'bg-primary-fixed text-on-primary-fixed'
                              : 'bg-surface-container text-on-surface-variant hover:bg-surface-container-high'
                      }`}
                    >
                      {idx + 1}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-2 text-xs text-on-surface-variant">
                <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-secondary" />
                <span>Server Sync Active</span>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Bottom Sticky Navigation matching STU-03 */}
      <nav className="sticky bottom-0 z-40 w-full bg-surface/95 shadow-[0_-2px_12px_rgba(0,0,0,0.05)] backdrop-blur-xl">
        <div className="mx-auto flex h-20 max-w-4xl items-center justify-between gap-4 px-4 sm:px-8">
          <Button
            variant="outline"
            disabled={currentIndex === 0}
            onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
          >
            <ArrowLeft className="h-4 w-4" /> Previous
          </Button>

          {currentIndex < attempt.questions.length - 1 ? (
            <Button onClick={() => setCurrentIndex((i) => i + 1)}>
              Next Question <ArrowRight className="h-4 w-4" />
            </Button>
          ) : (
            <Button
              variant="live"
              onClick={() => setConfirmSubmitOpen(true)}
              disabled={submitAttemptMutation.isPending}
            >
              <Send className="h-4 w-4" />
              Finish &amp; Submit
            </Button>
          )}
        </div>
      </nav>

      {/* Submit Confirmation Modal */}
      {confirmSubmitOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-on-surface/40 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl bg-surface-container-lowest p-6 shadow-2xl">
            <h3 className="font-headline text-xl font-bold text-on-surface">Submit Quiz Attempt?</h3>
            <p className="mt-2 text-sm text-on-surface-variant">
              You have answered <strong>{answeredCount}</strong> of{' '}
              <strong>{attempt.questions.length}</strong> questions. Once submitted, your score and
              XP are finalized server-side.
            </p>
            {submitAttemptMutation.isError && (
              <Alert variant="error" className="mt-3">
                {(submitAttemptMutation.error as Error).message}
              </Alert>
            )}
            <div className="mt-6 flex justify-end gap-3">
              <Button variant="outline" onClick={() => setConfirmSubmitOpen(false)}>
                Keep Reviewing
              </Button>
              <Button
                onClick={() => submitAttemptMutation.mutate()}
                disabled={submitAttemptMutation.isPending}
              >
                {submitAttemptMutation.isPending ? 'Scoring...' : 'Confirm Submit'}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
