import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowDown,
  ArrowUp,
  BookmarkPlus,
  Check,
  ChevronRight,
  Cloud,
  Database,
  Download,
  Eye,
  Plus,
  Radio,
  Rocket,
  School,
  Settings,
  Trash2,
} from 'lucide-react';
import type {
  Difficulty,
  EditorQuestionDto,
  QuestionBankItemDto,
  QuestionType,
  QuizSummaryDto,
} from '@quizpulse/shared';
import { AppShell } from '@/components/layout/AppShell';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { ErrorState } from '@/components/ui/StateBoundary';
import { apiFetch } from '@/lib/api';
import { triggerFileDownload } from '@/lib/question-bank-io';

interface OptionDraft {
  label: string;
  isCorrect: boolean;
}

interface CategoryItem {
  id: string;
  name: string;
}

export function QuizBuilderPage() {
  const { id: quizId = '' } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [selectedQuestionId, setSelectedQuestionId] = useState<string | null>(null);
  const [qType, setQType] = useState<QuestionType>('MCQ');
  const [prompt, setPrompt] = useState('');
  const [explanation, setExplanation] = useState('');
  const [points, setPoints] = useState(100);
  const [timeLimitSec, setTimeLimitSec] = useState(30);
  const [options, setOptions] = useState<OptionDraft[]>([
    { label: '', isCorrect: true },
    { label: '', isCorrect: false },
    { label: '', isCorrect: false },
    { label: '', isCorrect: false },
  ]);

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [bankDrawerOpen, setBankDrawerOpen] = useState(false);
  const [bankSearch, setBankSearch] = useState('');
  const [bankCategoryFilter, setBankCategoryFilter] = useState('');
  const [selectedBankIds, setSelectedBankIds] = useState<Set<string>>(new Set());

  const [quizTitleDraft, setQuizTitleDraft] = useState('');
  const [quizDescriptionDraft, setQuizDescriptionDraft] = useState('');
  const [quizCategoryDraft, setQuizCategoryDraft] = useState('');
  const [quizDifficultyDraft, setQuizDifficultyDraft] = useState<Difficulty>('MEDIUM');
  const [quizTimeLimitMinDraft, setQuizTimeLimitMinDraft] = useState('10');
  const [quizPassingScoreDraft, setQuizPassingScoreDraft] = useState(60);
  const [quizIsPublicDraft, setQuizIsPublicDraft] = useState(true);
  const [shuffleQuestions, setShuffleQuestions] = useState(false);
  const [shuffleOptions, setShuffleOptions] = useState(false);
  const [showExplanations, setShowExplanations] = useState(true);

  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const categoriesQuery = useQuery({
    queryKey: ['categories'],
    queryFn: () => apiFetch<CategoryItem[]>('/categories'),
  });

  const quizQuery = useQuery({
    queryKey: ['quiz', quizId],
    queryFn: () => apiFetch<QuizSummaryDto>(`/quizzes/${quizId}`),
    enabled: Boolean(quizId),
  });

  const questionsQuery = useQuery({
    queryKey: ['quiz', quizId, 'questions'],
    queryFn: () => apiFetch<EditorQuestionDto[]>(`/quizzes/${quizId}/questions`),
    enabled: Boolean(quizId),
  });

  const bankQuery = useQuery({
    queryKey: ['question-bank', 'drawer'],
    queryFn: () => apiFetch<QuestionBankItemDto[]>('/question-bank'),
    enabled: bankDrawerOpen,
  });

  useEffect(() => {
    if (quizQuery.data) {
      setQuizTitleDraft(quizQuery.data.title);
      setQuizDescriptionDraft(quizQuery.data.description ?? '');
      setQuizCategoryDraft(quizQuery.data.category.id);
      setQuizDifficultyDraft(quizQuery.data.difficulty);
      setQuizTimeLimitMinDraft(
        quizQuery.data.timeLimitSec ? String(Math.ceil(quizQuery.data.timeLimitSec / 60)) : '0',
      );
      setQuizPassingScoreDraft(quizQuery.data.passingScorePct);
      setQuizIsPublicDraft(quizQuery.data.isPublic);
      setShuffleQuestions(quizQuery.data.shuffleQuestions);
      setShuffleOptions(quizQuery.data.shuffleOptions);
      setShowExplanations(quizQuery.data.showExplanations);
    }
  }, [quizQuery.data]);

  const questions = questionsQuery.data ?? [];

  useEffect(() => {
    if (selectedQuestionId === 'NEW') return;
    if (questions.length > 0 && (!selectedQuestionId || !questions.some((q) => q.id === selectedQuestionId))) {
      loadQuestionIntoEditor(questions[0]!);
    }
  }, [questions, selectedQuestionId]);

  function loadQuestionIntoEditor(q: EditorQuestionDto) {
    setSelectedQuestionId(q.id);
    setQType(q.type);
    setPrompt(q.prompt);
    setExplanation(q.explanation ?? '');
    setPoints(q.points);
    setTimeLimitSec(q.timeLimitSec ?? 30);
    setOptions(q.options.map((o) => ({ label: o.label, isCorrect: o.isCorrect })));
    setErrorMsg(null);
  }

  function startNewBlankQuestion(type: QuestionType = 'MCQ') {
    setSelectedQuestionId('NEW');
    setQType(type);
    setPrompt('');
    setExplanation('');
    setPoints(100);
    setTimeLimitSec(30);
    setOptions(
      type === 'TRUE_FALSE'
        ? [
            { label: 'True', isCorrect: true },
            { label: 'False', isCorrect: false },
          ]
        : [
            { label: '', isCorrect: true },
            { label: '', isCorrect: false },
            { label: '', isCorrect: false },
            { label: '', isCorrect: false },
          ],
    );
    setErrorMsg(null);
  }

  function handleTypeSwitch(nextType: QuestionType) {
    setQType(nextType);
    if (nextType === 'TRUE_FALSE') {
      setOptions([
        { label: 'True', isCorrect: true },
        { label: 'False', isCorrect: false },
      ]);
      return;
    }
    if (nextType === 'MCQ') {
      const firstCorrectIdx = Math.max(
        0,
        options.findIndex((o) => o.isCorrect),
      );
      setOptions((prev) => prev.map((o, i) => ({ ...o, isCorrect: i === firstCorrectIdx })));
    }
  }

  function validateCurrentQuestion(): string | null {
    if (prompt.trim().length < 3) {
      return 'Question prompt must be at least 3 characters.';
    }
    if (options.length < 2) {
      return 'At least 2 answer options are required.';
    }
    if (options.some((o) => o.label.trim().length === 0)) {
      return 'All answer option labels must be non-empty.';
    }
    const correctCount = options.filter((o) => o.isCorrect).length;
    if ((qType === 'MCQ' || qType === 'TRUE_FALSE') && correctCount !== 1) {
      return `${qType} questions require exactly 1 correct answer.`;
    }
    if (qType === 'MULTI_SELECT' && correctCount < 1) {
      return 'Multi-Select questions require at least 1 correct answer.';
    }
    return null;
  }

  const saveQuestionMutation = useMutation({
    mutationFn: () => {
      const payload = {
        type: qType,
        prompt: prompt.trim(),
        explanation: explanation.trim() || null,
        points: Number(points) || 100,
        timeLimitSec: Number(timeLimitSec) || 30,
        options: options.map((o) => ({ label: o.label.trim(), isCorrect: o.isCorrect })),
      };
      if (selectedQuestionId && selectedQuestionId !== 'NEW') {
        return apiFetch<EditorQuestionDto>(`/quizzes/${quizId}/questions/${selectedQuestionId}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
      }
      return apiFetch<EditorQuestionDto>(`/quizzes/${quizId}/questions`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },
    onSuccess: (saved) => {
      setErrorMsg(null);
      setFeedbackMsg('Question saved');
      setSelectedQuestionId(saved.id);
      void queryClient.invalidateQueries({ queryKey: ['quiz', quizId, 'questions'] });
      void queryClient.invalidateQueries({ queryKey: ['quiz', quizId] });
    },
    onError: (err: Error) => setErrorMsg(err.message),
  });

  function handleSaveQuestion() {
    const validationErr = validateCurrentQuestion();
    if (validationErr) {
      setErrorMsg(validationErr);
      return;
    }
    saveQuestionMutation.mutate();
  }

  const saveToBankMutation = useMutation({
    mutationFn: () => {
      const catId = quizQuery.data?.category.id || categoriesQuery.data?.[0]?.id;
      return apiFetch('/question-bank', {
        method: 'POST',
        body: JSON.stringify({
          categoryId: catId,
          type: qType,
          difficulty: quizQuery.data?.difficulty ?? 'MEDIUM',
          prompt: prompt.trim(),
          explanation: explanation.trim() || null,
          points: Number(points) || 100,
          timeLimitSec: Number(timeLimitSec) || 30,
          tags: quizQuery.data?.tags ?? [],
          options: options.map((o) => ({ label: o.label.trim(), isCorrect: o.isCorrect })),
        }),
      });
    },
    onSuccess: () => {
      setErrorMsg(null);
      setFeedbackMsg('Saved question to Question Bank');
      void queryClient.invalidateQueries({ queryKey: ['question-bank'] });
    },
    onError: (err: Error) => setErrorMsg(err.message),
  });

  const deleteQuestionMutation = useMutation({
    mutationFn: (qId: string) =>
      apiFetch(`/quizzes/${quizId}/questions/${qId}`, { method: 'DELETE' }),
    onSuccess: () => {
      setSelectedQuestionId(null);
      setFeedbackMsg('Question deleted');
      void queryClient.invalidateQueries({ queryKey: ['quiz', quizId, 'questions'] });
      void queryClient.invalidateQueries({ queryKey: ['quiz', quizId] });
    },
    onError: (err: Error) => setErrorMsg(err.message),
  });

  const reorderMutation = useMutation({
    mutationFn: (orderedIds: string[]) =>
      apiFetch(`/quizzes/${quizId}/questions/reorder`, {
        method: 'PUT',
        body: JSON.stringify({ orderedIds }),
      }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['quiz', quizId, 'questions'] }),
  });

  const updateQuizSettingsMutation = useMutation({
    mutationFn: () =>
      apiFetch(`/quizzes/${quizId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          title: quizTitleDraft,
          description: quizDescriptionDraft.trim() || null,
          categoryId: quizCategoryDraft || undefined,
          difficulty: quizDifficultyDraft,
          timeLimitSec: Number(quizTimeLimitMinDraft) > 0 ? Number(quizTimeLimitMinDraft) * 60 : null,
          passingScorePct: Number(quizPassingScoreDraft),
          isPublic: quizIsPublicDraft,
          shuffleQuestions,
          shuffleOptions,
          showExplanations,
        }),
      }),
    onSuccess: () => {
      setSettingsOpen(false);
      setFeedbackMsg('Quiz settings updated');
      void queryClient.invalidateQueries({ queryKey: ['quiz', quizId] });
    },
    onError: (err: Error) => setErrorMsg(err.message),
  });

  const publishMutation = useMutation({
    mutationFn: () => apiFetch(`/quizzes/${quizId}/publish`, { method: 'POST' }),
    onSuccess: () => {
      setFeedbackMsg('Quiz published!');
      void queryClient.invalidateQueries({ queryKey: ['quiz', quizId] });
    },
    onError: (err: Error) => setErrorMsg(err.message),
  });

  const importBankMutation = useMutation({
    mutationFn: () =>
      apiFetch(`/quizzes/${quizId}/questions/import-bank`, {
        method: 'POST',
        body: JSON.stringify({ bankItemIds: [...selectedBankIds] }),
      }),
    onSuccess: () => {
      setBankDrawerOpen(false);
      setSelectedBankIds(new Set());
      setFeedbackMsg('Imported bank questions');
      void queryClient.invalidateQueries({ queryKey: ['quiz', quizId, 'questions'] });
      void queryClient.invalidateQueries({ queryKey: ['quiz', quizId] });
    },
    onError: (err: Error) => setErrorMsg(err.message),
  });

  const hostLiveMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ pinCode: string }>('/sessions', {
        method: 'POST',
        body: JSON.stringify({ quizId }),
      }),
    onSuccess: (s) => navigate(`/live/${s.pinCode}`),
    onError: (err: Error) => setErrorMsg(err.message),
  });

  async function handleExportQuizJson() {
    try {
      const data = await apiFetch<{ quiz: { slug?: string } }>(`/quizzes/${quizId}/export`);
      const filename = `${quiz?.slug ?? 'quiz'}-export.json`;
      triggerFileDownload(filename, JSON.stringify(data, null, 2), 'application/json');
      setFeedbackMsg('Exported quiz JSON');
    } catch (err) {
      setErrorMsg((err as Error).message);
    }
  }

  function moveQuestion(index: number, delta: -1 | 1) {
    const target = index + delta;
    if (target < 0 || target >= questions.length) return;
    const ids = questions.map((q) => q.id);
    [ids[index], ids[target]] = [ids[target]!, ids[index]!];
    reorderMutation.mutate(ids);
  }

  function handleCorrectToggle(optIdx: number) {
    setOptions((prev) =>
      prev.map((opt, idx) => {
        if (qType === 'MULTI_SELECT') {
          return idx === optIdx ? { ...opt, isCorrect: !opt.isCorrect } : opt;
        }
        return { ...opt, isCorrect: idx === optIdx };
      }),
    );
  }

  const filteredBankItems = useMemo(() => {
    const list = bankQuery.data ?? [];
    return list.filter((item) => {
      if (bankCategoryFilter && item.categoryId !== bankCategoryFilter) return false;
      if (bankSearch.trim()) {
        const needle = bankSearch.toLowerCase();
        return (
          item.prompt.toLowerCase().includes(needle) ||
          item.categoryName.toLowerCase().includes(needle)
        );
      }
      return true;
    });
  }, [bankQuery.data, bankCategoryFilter, bankSearch]);

  if (quizQuery.isError) {
    return (
      <AppShell>
        <ErrorState message={(quizQuery.error as Error).message} onRetry={() => void quizQuery.refetch()} />
      </AppShell>
    );
  }

  const quiz = quizQuery.data;
  const totalPoints = questions.reduce((acc, q) => acc + q.points, 0);

  return (
    <AppShell>
      <div className="flex flex-col space-y-6">
        {/* Top Quiz Bar */}
        <section className="flex flex-col justify-between gap-4 rounded-2xl bg-surface-container-lowest p-5 shadow-sm xl:flex-row xl:items-center">
          <div>
            <nav className="mb-1 flex items-center gap-1.5 text-xs font-medium text-on-surface-variant">
              <Link to="/instructor/quizzes" className="hover:text-primary">
                Quizzes
              </Link>
              <ChevronRight className="h-3.5 w-3.5" />
              <span className="font-semibold text-primary">Builder</span>
            </nav>
            <h1 className="font-headline text-xl font-bold text-on-surface md:text-2xl">
              {quiz?.title ?? 'Loading Quiz...'}
            </h1>
            <div className="mt-1 flex flex-wrap items-center gap-2.5 text-xs text-on-surface-variant">
              <span className="rounded-full bg-tertiary-fixed px-2 py-0.5 text-[11px] font-bold uppercase text-on-tertiary-fixed">
                {quiz?.status ?? 'DRAFT'}
              </span>
              <span className="inline-flex items-center gap-1">
                <Cloud className="h-4 w-4 text-secondary" />
                {feedbackMsg ?? 'Synced with API'}
              </span>
              <span className="font-mono font-semibold text-primary">
                {questions.length} Questions · {totalPoints} pts
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => setSettingsOpen(true)}>
              <Settings className="h-4 w-4" /> Settings
            </Button>
            <Button variant="outline" size="sm" onClick={() => setBankDrawerOpen(true)}>
              <Database className="h-4 w-4" /> Import from Bank
            </Button>
            <Button variant="outline" size="sm" onClick={() => void handleExportQuizJson()}>
              <Download className="h-4 w-4" /> Export JSON
            </Button>
            {quiz && (
              <Link to={`/quizzes/${quiz.id}`}>
                <Button variant="ghost" size="sm">
                  <Eye className="h-4 w-4" /> Preview
                </Button>
              </Link>
            )}
            {quiz?.status === 'PUBLISHED' ? (
              <Button variant="live" size="sm" onClick={() => hostLiveMutation.mutate()}>
                <Radio className="h-4 w-4" /> Host Live
              </Button>
            ) : (
              <Button size="sm" onClick={() => publishMutation.mutate()} disabled={publishMutation.isPending}>
                <Rocket className="h-4 w-4" /> Publish Quiz
              </Button>
            )}
          </div>
        </section>

        {errorMsg && <Alert variant="error">{errorMsg}</Alert>}

        {/* Two-Column Split-Pane Builder */}
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
          {/* LEFT PANE: Question Navigator */}
          <div className="flex flex-col gap-4 lg:sticky lg:top-20 lg:col-span-4 xl:col-span-3">
            <div className="flex flex-col gap-3 rounded-2xl bg-surface-container-lowest p-4 shadow-sm">
              <div className="flex items-center justify-between px-1">
                <div className="flex items-center gap-2">
                  <span className="font-headline text-sm font-bold text-on-surface">Questions</span>
                  <span className="rounded-full bg-surface-container px-2 py-0.5 font-mono text-xs font-bold text-primary">
                    {questions.length}
                  </span>
                </div>
                <span className="rounded-md bg-surface-container-low px-2 py-1 font-mono text-xs font-bold text-on-surface-variant">
                  {totalPoints} pts
                </span>
              </div>

              <button
                type="button"
                onClick={() => startNewBlankQuestion('MCQ')}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-surface-container-low px-3 py-2.5 font-headline text-xs font-bold text-primary transition-colors hover:bg-surface-container"
              >
                <Plus className="h-4 w-4" /> Add New Question
              </button>

              <div className="max-h-[60vh] space-y-2.5 overflow-y-auto pr-1">
                {questions.map((q, idx) => {
                  const active = q.id === selectedQuestionId;
                  return (
                    <div
                      key={q.id}
                      onClick={() => loadQuestionIntoEditor(q)}
                      className={`cursor-pointer rounded-xl p-3.5 transition-all ${
                        active
                          ? 'bg-surface-container text-on-surface shadow-sm ring-2 ring-primary'
                          : 'bg-surface-container-low text-on-surface-variant hover:bg-surface-container'
                      }`}
                    >
                      <div className="mb-1.5 flex items-center justify-between">
                        <span className="rounded bg-primary/10 px-1.5 py-0.5 font-mono text-xs font-bold text-primary">
                          Q{idx + 1}
                        </span>
                        <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            aria-label="Move up"
                            onClick={() => moveQuestion(idx, -1)}
                            className="p-0.5 hover:text-primary"
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            aria-label="Move down"
                            onClick={() => moveQuestion(idx, 1)}
                            className="p-0.5 hover:text-primary"
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            aria-label="Delete question"
                            onClick={() => deleteQuestionMutation.mutate(q.id)}
                            className="p-0.5 hover:text-error"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                      <p className="line-clamp-2 text-xs font-semibold text-on-surface">{q.prompt}</p>
                      <div className="mt-2 flex items-center justify-between font-mono text-[11px]">
                        <span className="rounded bg-primary/10 px-1.5 py-0.5 font-semibold text-primary">
                          {q.type}
                        </span>
                        <span className="font-bold text-on-surface">{q.points} pts</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* RIGHT MAIN EDITOR PANE */}
          <div className="flex flex-col gap-6 lg:col-span-8 xl:col-span-9">
            {/* Archetype Selector */}
            <div className="flex flex-col gap-2 rounded-2xl bg-surface-container-lowest p-4 shadow-sm">
              <div className="text-[11px] font-bold uppercase tracking-wider text-on-surface-variant">
                Question Archetype
              </div>
              <div className="grid grid-cols-3 gap-2">
                {(['MCQ', 'MULTI_SELECT', 'TRUE_FALSE'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => handleTypeSwitch(t)}
                    className={`rounded-xl px-3 py-2.5 font-headline text-xs font-bold transition-all ${
                      qType === t
                        ? 'bg-primary text-on-primary shadow-sm'
                        : 'bg-surface-container text-on-surface-variant hover:bg-surface-container-high'
                    }`}
                  >
                    {t === 'MCQ'
                      ? 'Multiple Choice'
                      : t === 'MULTI_SELECT'
                        ? 'Multi-Select'
                        : 'True / False'}
                  </button>
                ))}
              </div>
            </div>

            {/* Prompt & Config */}
            <div className="flex flex-col gap-4 rounded-2xl bg-surface-container-lowest p-6 shadow-sm">
              <label className="font-headline text-sm font-bold text-on-surface">
                Question Prompt
              </label>
              <textarea
                rows={3}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="Write a clear question prompt..."
                className="w-full rounded-xl bg-surface-container-low p-4 text-sm font-medium text-on-surface focus:bg-surface-container-lowest focus:outline-none focus:ring-2 focus:ring-primary"
              />

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="mb-1 block text-xs font-bold text-on-surface">Points</label>
                  <input
                    type="number"
                    min={10}
                    max={10000}
                    value={points}
                    onChange={(e) => setPoints(Number(e.target.value))}
                    className="w-full rounded-lg bg-surface-container px-3 py-2 font-mono text-sm font-bold"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-on-surface">
                    Time Limit (sec)
                  </label>
                  <input
                    type="number"
                    min={5}
                    max={600}
                    value={timeLimitSec}
                    onChange={(e) => setTimeLimitSec(Number(e.target.value))}
                    className="w-full rounded-lg bg-surface-container px-3 py-2 font-mono text-sm font-bold"
                  />
                </div>
              </div>
            </div>

            {/* Answer Options Section */}
            <div className="flex flex-col gap-4 rounded-2xl bg-surface-container-lowest p-6 shadow-sm">
              <div>
                <h2 className="font-headline text-base font-bold text-on-surface">Answer Options</h2>
                <p className="text-xs text-on-surface-variant">
                  {qType === 'MULTI_SELECT'
                    ? 'Toggle one or more correct choices.'
                    : 'Select exactly one correct choice.'}
                </p>
              </div>

              <div className="space-y-3">
                {options.map((opt, idx) => (
                  <div
                    key={idx}
                    className="flex items-center gap-3 rounded-xl bg-surface-container-low p-3.5"
                  >
                    <button
                      type="button"
                      onClick={() => handleCorrectToggle(idx)}
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg font-headline text-xs font-bold ${
                        opt.isCorrect
                          ? 'bg-emerald-600 text-white shadow-sm'
                          : 'bg-surface-container-highest text-on-surface-variant'
                      }`}
                    >
                      {opt.isCorrect ? <Check className="h-4 w-4" /> : String.fromCharCode(65 + idx)}
                    </button>

                    <input
                      type="text"
                      value={opt.label}
                      onChange={(e) =>
                        setOptions((prev) =>
                          prev.map((o, i) => (i === idx ? { ...o, label: e.target.value } : o)),
                        )
                      }
                      placeholder={`Option ${String.fromCharCode(65 + idx)}`}
                      className="flex-1 bg-transparent text-sm font-medium text-on-surface focus:outline-none"
                    />

                    {opt.isCorrect && (
                      <span className="hidden rounded-full bg-emerald-100 px-2.5 py-1 text-[11px] font-bold uppercase text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-200 sm:inline">
                        Correct ✓
                      </span>
                    )}

                    {qType !== 'TRUE_FALSE' && options.length > 2 && (
                      <button
                        type="button"
                        onClick={() => setOptions((prev) => prev.filter((_, i) => i !== idx))}
                        className="p-1 text-outline hover:text-error"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                ))}
              </div>

              {qType !== 'TRUE_FALSE' && options.length < 8 && (
                <button
                  type="button"
                  onClick={() => setOptions((prev) => [...prev, { label: '', isCorrect: false }])}
                  className="inline-flex items-center gap-2 self-start rounded-xl bg-surface-container-low px-4 py-2 font-headline text-xs font-bold text-primary hover:bg-surface-container"
                >
                  <Plus className="h-4 w-4" /> Add Option Row
                </button>
              )}
            </div>

            {/* Scholar Explanation & Actions */}
            <div className="flex flex-col gap-3 rounded-2xl bg-surface-container-lowest p-6 shadow-sm">
              <div className="flex items-center gap-2">
                <School className="h-5 w-5 text-primary" />
                <h3 className="font-headline text-sm font-bold text-on-surface">
                  Scholar Explanation &amp; Post-Submit Rationale
                </h3>
              </div>
              <textarea
                rows={2}
                value={explanation}
                onChange={(e) => setExplanation(e.target.value)}
                placeholder="Shown to learners only after submission or reveal..."
                className="w-full rounded-xl bg-surface-container-low p-4 text-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"
              />
              <div className="flex flex-wrap justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="lg"
                  disabled={saveToBankMutation.isPending}
                  onClick={() => {
                    const validationErr = validateCurrentQuestion();
                    if (validationErr) {
                      setErrorMsg(validationErr);
                      return;
                    }
                    saveToBankMutation.mutate();
                  }}
                >
                  <BookmarkPlus className="h-4 w-4" />
                  {saveToBankMutation.isPending ? 'Saving...' : 'Save to Bank'}
                </Button>
                <Button
                  size="lg"
                  onClick={handleSaveQuestion}
                  disabled={saveQuestionMutation.isPending}
                >
                  {saveQuestionMutation.isPending
                    ? 'Saving...'
                    : selectedQuestionId && selectedQuestionId !== 'NEW'
                      ? 'Save Question Changes'
                      : 'Add Question to Quiz'}
                </Button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Settings Modal */}
      {settingsOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-on-surface/40 p-4 backdrop-blur-sm">
          <div className="max-h-[90vh] w-full max-w-lg space-y-4 overflow-y-auto rounded-2xl bg-surface-container-lowest p-6 shadow-2xl">
            <h3 className="font-headline text-lg font-bold">Quiz Settings</h3>
            <div>
              <label className="mb-1 block text-xs font-bold uppercase text-on-surface-variant">
                Quiz Title
              </label>
              <input
                value={quizTitleDraft}
                onChange={(e) => setQuizTitleDraft(e.target.value)}
                className="w-full rounded-xl bg-surface-container-low px-3 py-2 text-sm font-medium"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold uppercase text-on-surface-variant">
                Description
              </label>
              <textarea
                rows={2}
                value={quizDescriptionDraft}
                onChange={(e) => setQuizDescriptionDraft(e.target.value)}
                className="w-full rounded-xl bg-surface-container-low px-3 py-2 text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-bold uppercase text-on-surface-variant">
                  Category
                </label>
                <select
                  value={quizCategoryDraft}
                  onChange={(e) => setQuizCategoryDraft(e.target.value)}
                  className="h-10 w-full rounded-xl bg-surface-container-low px-3 text-sm"
                >
                  {categoriesQuery.data?.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold uppercase text-on-surface-variant">
                  Difficulty
                </label>
                <select
                  value={quizDifficultyDraft}
                  onChange={(e) => setQuizDifficultyDraft(e.target.value as Difficulty)}
                  className="h-10 w-full rounded-xl bg-surface-container-low px-3 text-sm"
                >
                  <option value="EASY">Easy</option>
                  <option value="MEDIUM">Medium</option>
                  <option value="HARD">Hard</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold uppercase text-on-surface-variant">
                  Time Limit (Min)
                </label>
                <input
                  type="number"
                  min={0}
                  max={240}
                  value={quizTimeLimitMinDraft}
                  onChange={(e) => setQuizTimeLimitMinDraft(e.target.value)}
                  className="w-full rounded-xl bg-surface-container-low px-3 py-2 font-mono text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold uppercase text-on-surface-variant">
                  Passing Score (%)
                </label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={quizPassingScoreDraft}
                  onChange={(e) => setQuizPassingScoreDraft(Number(e.target.value))}
                  className="w-full rounded-xl bg-surface-container-low px-3 py-2 font-mono text-sm"
                />
              </div>
            </div>
            <label className="flex items-center justify-between text-sm">
              <span>Public in Explore Catalog</span>
              <input
                type="checkbox"
                checked={quizIsPublicDraft}
                onChange={(e) => setQuizIsPublicDraft(e.target.checked)}
              />
            </label>
            <label className="flex items-center justify-between text-sm">
              <span>Shuffle Question Order</span>
              <input
                type="checkbox"
                checked={shuffleQuestions}
                onChange={(e) => setShuffleQuestions(e.target.checked)}
              />
            </label>
            <label className="flex items-center justify-between text-sm">
              <span>Shuffle Option Order</span>
              <input
                type="checkbox"
                checked={shuffleOptions}
                onChange={(e) => setShuffleOptions(e.target.checked)}
              />
            </label>
            <label className="flex items-center justify-between text-sm">
              <span>Show Explanations Post-Submit</span>
              <input
                type="checkbox"
                checked={showExplanations}
                onChange={(e) => setShowExplanations(e.target.checked)}
              />
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="ghost" onClick={() => setSettingsOpen(false)}>
                Cancel
              </Button>
              <Button onClick={() => updateQuizSettingsMutation.mutate()}>Save Settings</Button>
            </div>
          </div>
        </div>
      )}

      {/* Question Bank Import Modal */}
      {bankDrawerOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-on-surface/40 p-4 backdrop-blur-sm">
          <div className="flex max-h-[82vh] w-full max-w-2xl flex-col space-y-4 rounded-2xl bg-surface-container-lowest p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="font-headline text-lg font-bold">Import from Question Bank</h3>
              {filteredBankItems.length > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    setSelectedBankIds((prev) =>
                      prev.size === filteredBankItems.length
                        ? new Set()
                        : new Set(filteredBankItems.map((i) => i.id)),
                    )
                  }
                  className="text-xs font-bold text-primary hover:underline"
                >
                  {selectedBankIds.size === filteredBankItems.length ? 'Clear All' : 'Select All'}
                </button>
              )}
            </div>

            {importBankMutation.isError && (
              <Alert variant="error">{(importBankMutation.error as Error).message}</Alert>
            )}

            <div className="grid gap-2 sm:grid-cols-2">
              <input
                value={bankSearch}
                onChange={(e) => setBankSearch(e.target.value)}
                placeholder="Filter bank questions..."
                className="h-9 rounded-lg border border-outline-variant bg-surface-container-low px-3 text-sm"
              />
              <select
                value={bankCategoryFilter}
                onChange={(e) => setBankCategoryFilter(e.target.value)}
                className="h-9 rounded-lg border border-outline-variant bg-surface-container-low px-3 text-sm"
              >
                <option value="">All Categories</option>
                {categoriesQuery.data?.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex-1 space-y-2 overflow-y-auto">
              {filteredBankItems.length > 0 ? (
                filteredBankItems.map((item) => {
                  const checked = selectedBankIds.has(item.id);
                  return (
                    <label
                      key={item.id}
                      className="flex cursor-pointer items-start gap-3 rounded-xl bg-surface-container-low p-3"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setSelectedBankIds((prev) => {
                            const next = new Set(prev);
                            if (next.has(item.id)) next.delete(item.id);
                            else next.add(item.id);
                            return next;
                          })
                        }
                      />
                      <div>
                        <p className="text-sm font-semibold text-on-surface">{item.prompt}</p>
                        <p className="text-xs text-on-surface-variant">
                          {item.categoryName} · {item.type} · {item.difficulty} · {item.defaultPoints} pts
                        </p>
                      </div>
                    </label>
                  );
                })
              ) : (
                <p className="text-sm text-on-surface-variant">
                  No matching Question Bank items. Create or bulk-import items in Question Bank first.
                </p>
              )}
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setBankDrawerOpen(false)}>
                Close
              </Button>
              <Button
                disabled={selectedBankIds.size === 0 || importBankMutation.isPending}
                onClick={() => importBankMutation.mutate()}
              >
                Import {selectedBankIds.size} Selected
              </Button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
