import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Check,
  Download,
  Edit3,
  FileJson,
  FileSpreadsheet,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import type { Difficulty, QuestionBankItemDto, QuestionType } from '@quizpulse/shared';
import { AppShell } from '@/components/layout/AppShell';
import { Alert } from '@/components/ui/Alert';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { EmptyState, ErrorState } from '@/components/ui/StateBoundary';
import { apiFetch, apiFetchText } from '@/lib/api';
import {
  parseQuestionBankPayload,
  SAMPLE_BANK_IMPORT_DATASET,
  triggerFileDownload,
  type ParsedBankImportItem,
} from '@/lib/question-bank-io';

interface CategoryItem {
  id: string;
  name: string;
  slug: string;
}

export function QuestionBankPage() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [filterCategoryId, setFilterCategoryId] = useState('');
  const [filterDifficulty, setFilterDifficulty] = useState<Difficulty | ''>('');
  const [filterType, setFilterType] = useState<QuestionType | ''>('');

  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [type, setType] = useState<QuestionType>('MCQ');
  const [difficulty, setDifficulty] = useState<Difficulty>('MEDIUM');
  const [categoryId, setCategoryId] = useState('');
  const [prompt, setPrompt] = useState('');
  const [explanation, setExplanation] = useState('');
  const [points, setPoints] = useState(100);
  const [timeLimitSec, setTimeLimitSec] = useState(30);
  const [tagsText, setTagsText] = useState('');
  const [options, setOptions] = useState([
    { label: '', isCorrect: true },
    { label: '', isCorrect: false },
    { label: '', isCorrect: false },
    { label: '', isCorrect: false },
  ]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [bannerMsg, setBannerMsg] = useState<string | null>(null);

  // Import modal state
  const [importOpen, setImportOpen] = useState(false);
  const [importText, setImportText] = useState('');
  const [importDefaultCategoryId, setImportDefaultCategoryId] = useState('');
  const [importError, setImportError] = useState<string | null>(null);

  const categoriesQuery = useQuery({
    queryKey: ['categories'],
    queryFn: () => apiFetch<CategoryItem[]>('/categories'),
  });

  const bankQueryString = useMemo(() => {
    const p = new URLSearchParams();
    if (search.trim()) p.set('q', search.trim());
    if (filterCategoryId) p.set('categoryId', filterCategoryId);
    if (filterDifficulty) p.set('difficulty', filterDifficulty);
    if (filterType) p.set('type', filterType);
    const qs = p.toString();
    return qs ? `?${qs}` : '';
  }, [search, filterCategoryId, filterDifficulty, filterType]);

  const bankQuery = useQuery({
    queryKey: ['question-bank', search, filterCategoryId, filterDifficulty, filterType],
    queryFn: () => apiFetch<QuestionBankItemDto[]>(`/question-bank${bankQueryString}`),
  });

  function resetForm() {
    setEditingId(null);
    setType('MCQ');
    setDifficulty('MEDIUM');
    setCategoryId(categoriesQuery.data?.[0]?.id ?? '');
    setPrompt('');
    setExplanation('');
    setPoints(100);
    setTimeLimitSec(30);
    setTagsText('');
    setOptions([
      { label: '', isCorrect: true },
      { label: '', isCorrect: false },
      { label: '', isCorrect: false },
      { label: '', isCorrect: false },
    ]);
    setErrorMsg(null);
  }

  function openEditForm(item: QuestionBankItemDto) {
    setEditingId(item.id);
    setCategoryId(item.categoryId);
    setType(item.type);
    setDifficulty(item.difficulty);
    setPrompt(item.prompt);
    setExplanation(item.explanation ?? '');
    setPoints(item.defaultPoints);
    setTimeLimitSec(item.defaultTimeLimitSec);
    setTagsText(item.tags.join(', '));
    setOptions(item.options.map((o) => ({ label: o.label, isCorrect: o.isCorrect })));
    setErrorMsg(null);
    setFormOpen(true);
  }

  const saveMutation = useMutation({
    mutationFn: () => {
      const tags = tagsText
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);
      const payload = {
        categoryId: categoryId || categoriesQuery.data?.[0]?.id,
        type,
        difficulty,
        prompt,
        explanation: explanation || null,
        points: Number(points) || 100,
        timeLimitSec: Number(timeLimitSec) || 30,
        tags,
        options,
      };
      if (editingId) {
        return apiFetch(`/question-bank/${editingId}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
      }
      return apiFetch('/question-bank', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },
    onSuccess: () => {
      setFormOpen(false);
      setBannerMsg(editingId ? 'Updated Question Bank item.' : 'Added question to Question Bank.');
      resetForm();
      void queryClient.invalidateQueries({ queryKey: ['question-bank'] });
    },
    onError: (err: Error) => setErrorMsg(err.message),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/question-bank/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      setBannerMsg('Deleted Question Bank item.');
      void queryClient.invalidateQueries({ queryKey: ['question-bank'] });
    },
  });

  const parsedPreview = useMemo<{ items: ParsedBankImportItem[]; error: string | null }>(() => {
    if (!importText.trim()) return { items: [], error: null };
    try {
      const items = parseQuestionBankPayload(importText);
      return { items, error: null };
    } catch (err) {
      return { items: [], error: (err as Error).message };
    }
  }, [importText]);

  const bulkImportMutation = useMutation({
    mutationFn: () => {
      const items = parseQuestionBankPayload(importText);
      return apiFetch<{ importedCount: number; items: QuestionBankItemDto[] }>(
        '/question-bank/import',
        {
          method: 'POST',
          body: JSON.stringify({
            defaultCategoryId: importDefaultCategoryId || categoriesQuery.data?.[0]?.id,
            items,
          }),
        },
      );
    },
    onSuccess: (res) => {
      setImportOpen(false);
      setImportText('');
      setImportError(null);
      setBannerMsg(`Imported ${res.importedCount} question(s) into your Question Bank.`);
      void queryClient.invalidateQueries({ queryKey: ['question-bank'] });
    },
    onError: (err: Error) => setImportError(err.message),
  });

  async function handleExport(format: 'json' | 'csv') {
    setErrorMsg(null);
    try {
      const sep = bankQueryString ? '&' : '?';
      if (format === 'csv') {
        const csv = await apiFetchText(`/question-bank/export${bankQueryString}${sep}format=csv`);
        triggerFileDownload('quizpulse-question-bank.csv', csv, 'text/csv;charset=utf-8');
        setBannerMsg('Exported Question Bank as CSV.');
      } else {
        const data = await apiFetch<{ exportedAt: string; count: number; items: unknown[] }>(
          `/question-bank/export${bankQueryString}${sep}format=json`,
        );
        triggerFileDownload(
          'quizpulse-question-bank.json',
          JSON.stringify(data, null, 2),
          'application/json',
        );
        setBannerMsg(`Exported ${data.count} Question Bank item(s) as JSON.`);
      }
    } catch (err) {
      setErrorMsg((err as Error).message);
    }
  }

  function handleFileUpload(file: File | undefined) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setImportText(typeof reader.result === 'string' ? reader.result : '');
      setImportError(null);
    };
    reader.readAsText(file);
  }

  function handleTypeChange(next: QuestionType) {
    setType(next);
    if (next === 'TRUE_FALSE') {
      setOptions([
        { label: 'True', isCorrect: true },
        { label: 'False', isCorrect: false },
      ]);
    } else if (next === 'MCQ') {
      const firstCorrectIdx = Math.max(
        0,
        options.findIndex((o) => o.isCorrect),
      );
      setOptions((prev) => prev.map((o, i) => ({ ...o, isCorrect: i === firstCorrectIdx })));
    }
  }

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div>
            <h1 className="font-headline text-2xl font-extrabold text-on-surface">
              Reusable Question Bank
            </h1>
            <p className="text-sm text-on-surface-variant">
              Curate modular questions, bulk import/export JSON or CSV datasets, and clone into quizzes.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              onClick={() => {
                setImportError(null);
                setImportOpen(true);
              }}
            >
              <Upload className="h-4 w-4" /> Import JSON / CSV
            </Button>
            <Button variant="outline" onClick={() => void handleExport('json')}>
              <FileJson className="h-4 w-4" /> Export JSON
            </Button>
            <Button variant="outline" onClick={() => void handleExport('csv')}>
              <FileSpreadsheet className="h-4 w-4" /> Export CSV
            </Button>
            <Button
              onClick={() => {
                if (formOpen && !editingId) {
                  setFormOpen(false);
                } else {
                  resetForm();
                  setFormOpen(true);
                }
              }}
            >
              <Plus className="h-4 w-4" /> Add Bank Question
            </Button>
          </div>
        </div>

        {/* Filter Bar */}
        <Card className="grid gap-3 rounded-2xl border-0 bg-surface-container-lowest p-4 shadow-sm sm:grid-cols-4">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-on-surface-variant" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search bank prompts..."
              className="pl-9"
              aria-label="Search bank prompts"
            />
          </div>
          <select
            value={filterCategoryId}
            onChange={(e) => setFilterCategoryId(e.target.value)}
            aria-label="Filter bank by category"
            className="h-10 rounded-lg border border-outline-variant bg-surface-container-lowest px-3 text-sm text-on-surface"
          >
            <option value="">All Categories</option>
            {categoriesQuery.data?.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <select
            value={filterDifficulty}
            onChange={(e) => setFilterDifficulty(e.target.value as Difficulty | '')}
            aria-label="Filter bank by difficulty"
            className="h-10 rounded-lg border border-outline-variant bg-surface-container-lowest px-3 text-sm text-on-surface"
          >
            <option value="">All Difficulties</option>
            <option value="EASY">Easy</option>
            <option value="MEDIUM">Medium</option>
            <option value="HARD">Hard</option>
          </select>
          <select
            value={filterType}
            onChange={(e) => setFilterType(e.target.value as QuestionType | '')}
            aria-label="Filter bank by type"
            className="h-10 rounded-lg border border-outline-variant bg-surface-container-lowest px-3 text-sm text-on-surface"
          >
            <option value="">All Archetypes</option>
            <option value="MCQ">MCQ</option>
            <option value="MULTI_SELECT">Multi-Select</option>
            <option value="TRUE_FALSE">True / False</option>
          </select>
        </Card>

        {bannerMsg && <Alert variant="success">{bannerMsg}</Alert>}
        {errorMsg && !formOpen && <Alert variant="error">{errorMsg}</Alert>}

        {formOpen && (
          <Card className="space-y-4 rounded-2xl border-0 bg-surface-container-lowest p-6 shadow-md">
            <h2 className="font-headline text-lg font-bold">
              {editingId ? 'Edit Bank Item' : 'New Bank Item'}
            </h2>
            {errorMsg && <Alert variant="error">{errorMsg}</Alert>}
            <div className="grid gap-3 sm:grid-cols-3">
              <select
                value={categoryId || categoriesQuery.data?.[0]?.id || ''}
                onChange={(e) => setCategoryId(e.target.value)}
                aria-label="Question category"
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
                onChange={(e) => handleTypeChange(e.target.value as QuestionType)}
                aria-label="Question type"
                className="h-10 rounded-lg border border-outline-variant bg-surface-container-lowest px-3 text-sm text-on-surface"
              >
                <option value="MCQ">MCQ</option>
                <option value="MULTI_SELECT">Multi-Select</option>
                <option value="TRUE_FALSE">True / False</option>
              </select>
              <select
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value as Difficulty)}
                aria-label="Question difficulty"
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
              className="w-full rounded-xl bg-surface-container-low p-3 text-sm text-on-surface"
            />

            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-bold text-on-surface-variant">
                  Default Points
                </label>
                <Input
                  type="number"
                  min={10}
                  max={10000}
                  value={points}
                  onChange={(e) => setPoints(Number(e.target.value))}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-on-surface-variant">
                  Time Limit (sec)
                </label>
                <Input
                  type="number"
                  min={5}
                  max={600}
                  value={timeLimitSec}
                  onChange={(e) => setTimeLimitSec(Number(e.target.value))}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-on-surface-variant">
                  Tags (comma separated)
                </label>
                <Input
                  value={tagsText}
                  onChange={(e) => setTagsText(e.target.value)}
                  placeholder="postgresql, indexes"
                />
              </div>
            </div>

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
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-xs font-bold ${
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
                  {type !== 'TRUE_FALSE' && options.length > 2 && (
                    <button
                      type="button"
                      aria-label={`Remove option ${idx + 1}`}
                      onClick={() => setOptions((prev) => prev.filter((_, i) => i !== idx))}
                      className="p-1 text-outline hover:text-error"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              ))}
              {type !== 'TRUE_FALSE' && options.length < 8 && (
                <button
                  type="button"
                  onClick={() => setOptions((prev) => [...prev, { label: '', isCorrect: false }])}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-surface-container-low px-3 py-1.5 text-xs font-bold text-primary hover:bg-surface-container"
                >
                  <Plus className="h-3.5 w-3.5" /> Add Option
                </button>
              )}
            </div>

            <Input
              value={explanation}
              onChange={(e) => setExplanation(e.target.value)}
              placeholder="Optional explanation..."
            />

            <div className="flex justify-end gap-2">
              <Button
                variant="ghost"
                onClick={() => {
                  setFormOpen(false);
                  resetForm();
                }}
              >
                Cancel
              </Button>
              <Button onClick={() => saveMutation.mutate()} disabled={saveMutation.isPending}>
                {saveMutation.isPending
                  ? 'Saving...'
                  : editingId
                    ? 'Update Bank Item'
                    : 'Save to Bank'}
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
            description="Create reusable questions once or bulk import a JSON/CSV dataset."
            actionLabel="Import Sample Dataset"
            onAction={() => {
              setImportText(JSON.stringify(SAMPLE_BANK_IMPORT_DATASET, null, 2));
              setImportOpen(true);
            }}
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
                    {item.tags.map((t) => (
                      <Badge key={t} variant="muted">
                        #{t}
                      </Badge>
                    ))}
                  </div>
                  <p className="font-headline text-base font-bold text-on-surface">{item.prompt}</p>
                  <p className="text-xs text-on-surface-variant">
                    {item.options.length} options · {item.defaultPoints} pts ·{' '}
                    {item.defaultTimeLimitSec}s
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label={`Edit ${item.prompt}`}
                    onClick={() => openEditForm(item)}
                  >
                    <Edit3 className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label={`Delete ${item.prompt}`}
                    className="text-error hover:bg-error-container"
                    onClick={() => deleteMutation.mutate(item.id)}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>

      {/* Bulk Import Modal (JSON / CSV) */}
      {importOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-on-surface/40 p-4 backdrop-blur-sm">
          <div className="flex max-h-[88vh] w-full max-w-2xl flex-col space-y-4 rounded-2xl bg-surface-container-lowest p-6 shadow-2xl">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="font-headline text-lg font-bold text-on-surface">
                  Bulk Import Questions (JSON or CSV)
                </h3>
                <p className="text-xs text-on-surface-variant">
                  Upload a `.json`/`.csv` file, paste structured questions, or test with the sample dataset.
                </p>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setImportText(JSON.stringify(SAMPLE_BANK_IMPORT_DATASET, null, 2));
                  setImportError(null);
                }}
              >
                <Sparkles className="h-3.5 w-3.5" /> Load Sample Dataset
              </Button>
            </div>

            {(importError || parsedPreview.error) && (
              <Alert variant="error">{importError || parsedPreview.error}</Alert>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-bold uppercase text-on-surface-variant">
                  Upload File (.json / .csv)
                </label>
                <input
                  type="file"
                  accept=".json,.csv,application/json,text/csv"
                  onChange={(e) => handleFileUpload(e.target.files?.[0])}
                  className="block w-full text-xs text-on-surface-variant file:mr-3 file:rounded-lg file:border-0 file:bg-primary/10 file:px-3 file:py-2 file:text-xs file:font-bold file:text-primary"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold uppercase text-on-surface-variant">
                  Fallback Category
                </label>
                <select
                  value={importDefaultCategoryId || categoriesQuery.data?.[0]?.id || ''}
                  onChange={(e) => setImportDefaultCategoryId(e.target.value)}
                  className="h-9 w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-3 text-sm text-on-surface"
                >
                  {categoriesQuery.data?.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <textarea
              rows={9}
              value={importText}
              onChange={(e) => {
                setImportText(e.target.value);
                setImportError(null);
              }}
              placeholder='Paste JSON array or CSV rows (headers: prompt,type,difficulty,categorySlug,points,timeLimitSec,explanation,tags,optionA,optionB,optionC,optionD,correctOptions)...'
              className="w-full rounded-xl border border-outline-variant bg-surface-container-low p-3 font-mono text-xs text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"
            />

            {parsedPreview.items.length > 0 && (
              <div className="rounded-xl bg-surface-container-low px-4 py-2.5 text-xs font-semibold text-secondary">
                Ready to import {parsedPreview.items.length} validated question(s):{' '}
                {parsedPreview.items.map((p) => p.type).join(', ')}
              </div>
            )}

            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setImportOpen(false)}>
                Cancel
              </Button>
              <Button
                disabled={
                  parsedPreview.items.length === 0 ||
                  Boolean(parsedPreview.error) ||
                  bulkImportMutation.isPending
                }
                onClick={() => bulkImportMutation.mutate()}
              >
                <Download className="h-4 w-4 rotate-180" />
                {bulkImportMutation.isPending
                  ? 'Importing...'
                  : `Import ${parsedPreview.items.length} Questions`}
              </Button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
