import type { Difficulty, QuestionType } from '@quizpulse/shared';

export interface ParsedBankImportItem {
  categoryId?: string;
  categorySlug?: string;
  type: QuestionType;
  difficulty: Difficulty;
  prompt: string;
  explanation?: string | null;
  points: number;
  timeLimitSec: number;
  tags: string[];
  options: Array<{ label: string; isCorrect: boolean }>;
}

export const SAMPLE_BANK_IMPORT_DATASET: ParsedBankImportItem[] = [
  {
    categorySlug: 'computer-science',
    type: 'MCQ',
    difficulty: 'MEDIUM',
    prompt: 'Which PostgreSQL index type is best suited for full-text search or JSONB containment queries?',
    explanation: 'GIN (Generalized Inverted Index) efficiently indexes composite values like JSONB, arrays, and tsvector.',
    points: 120,
    timeLimitSec: 30,
    tags: ['postgresql', 'indexes'],
    options: [
      { label: 'GIN (Generalized Inverted Index)', isCorrect: true },
      { label: 'BRIN (Block Range Index)', isCorrect: false },
      { label: 'HASH index on primary key', isCorrect: false },
      { label: 'Unindexed sequential scan', isCorrect: false },
    ],
  },
  {
    categorySlug: 'stem-physics',
    type: 'TRUE_FALSE',
    difficulty: 'EASY',
    prompt: 'The speed of light in vacuum is invariant for all inertial observers.',
    explanation: 'Einstein’s second postulate of special relativity states that c is constant in all inertial frames.',
    points: 100,
    timeLimitSec: 25,
    tags: ['physics', 'relativity'],
    options: [
      { label: 'True', isCorrect: true },
      { label: 'False', isCorrect: false },
    ],
  },
  {
    categorySlug: 'business-economics',
    type: 'MULTI_SELECT',
    difficulty: 'MEDIUM',
    prompt: 'Which metrics improve when customer churn decreases in a subscription business?',
    explanation: 'Lower churn increases Customer Lifetime Value (LTV) and Net Revenue Retention (NRR).',
    points: 150,
    timeLimitSec: 35,
    tags: ['saas', 'metrics'],
    options: [
      { label: 'Customer Lifetime Value (LTV)', isCorrect: true },
      { label: 'Net Revenue Retention (NRR)', isCorrect: true },
      { label: 'Monthly Logo Churn Rate', isCorrect: false },
      { label: 'Customer Acquisition Cost (CAC)', isCorrect: false },
    ],
  },
];

function parseCsvLine(line: string): string[] {
  const cells: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]!;
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      cells.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

function parseCsvRows(raw: string): string[][] {
  const rows: string[][] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i]!;
    if (ch === '"') {
      inQuotes = !inQuotes;
      current += ch;
    } else if ((ch === '\n' || ch === '\r') && !inQuotes) {
      if (ch === '\r' && raw[i + 1] === '\n') i += 1;
      if (current.trim().length > 0) {
        rows.push(parseCsvLine(current));
      }
      current = '';
    } else {
      current += ch;
    }
  }
  if (current.trim().length > 0) {
    rows.push(parseCsvLine(current));
  }
  return rows;
}

function normalizeQuestionType(raw: unknown): QuestionType {
  const v = String(raw ?? 'MCQ').trim().toUpperCase();
  if (v === 'TRUE_FALSE' || v === 'MULTI_SELECT' || v === 'MCQ') return v;
  return 'MCQ';
}

function normalizeDifficulty(raw: unknown): Difficulty {
  const v = String(raw ?? 'MEDIUM').trim().toUpperCase();
  if (v === 'EASY' || v === 'HARD' || v === 'MEDIUM') return v;
  return 'MEDIUM';
}

export function parseQuestionBankPayload(rawText: string): ParsedBankImportItem[] {
  const trimmed = rawText.trim();
  if (!trimmed) {
    throw new Error('Paste JSON or CSV content, or upload a file first.');
  }

  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    const parsed = JSON.parse(trimmed) as unknown;
    const rawItems = Array.isArray(parsed)
      ? parsed
      : typeof parsed === 'object' && parsed !== null && Array.isArray((parsed as { items?: unknown }).items)
        ? (parsed as { items: unknown[] }).items
        : null;

    if (!rawItems || rawItems.length === 0) {
      throw new Error('JSON must be an array of questions or { "items": [...] }.');
    }

    return rawItems.map((entry, idx) => {
      const obj = entry as Record<string, unknown>;
      const prompt = String(obj.prompt ?? '').trim();
      if (prompt.length < 3) {
        throw new Error(`Item #${idx + 1} has an invalid or missing prompt.`);
      }
      const rawOptions = Array.isArray(obj.options) ? obj.options : [];
      if (rawOptions.length < 2) {
        throw new Error(`Item #${idx + 1} must have at least 2 options.`);
      }
      return {
        ...(typeof obj.categoryId === 'string' ? { categoryId: obj.categoryId } : {}),
        ...(typeof obj.categorySlug === 'string' ? { categorySlug: obj.categorySlug } : {}),
        type: normalizeQuestionType(obj.type),
        difficulty: normalizeDifficulty(obj.difficulty),
        prompt,
        explanation: typeof obj.explanation === 'string' ? obj.explanation : null,
        points: Number(obj.points ?? obj.defaultPoints ?? 100) || 100,
        timeLimitSec: Number(obj.timeLimitSec ?? obj.defaultTimeLimitSec ?? 30) || 30,
        tags: Array.isArray(obj.tags) ? obj.tags.map((t) => String(t).trim()).filter(Boolean) : [],
        options: rawOptions.map((o) => {
          const opt = o as Record<string, unknown>;
          return {
            label: String(opt.label ?? '').trim(),
            isCorrect: Boolean(opt.isCorrect),
          };
        }),
      };
    });
  }

  // Parse CSV format: prompt,type,difficulty,categorySlug/categoryName,points,timeLimitSec,explanation,tags,optionA,optionB,optionC,optionD,correctOptions
  const rows = parseCsvRows(trimmed);
  if (rows.length < 2) {
    throw new Error('CSV must include a header row and at least one question row.');
  }

  const headers = rows[0]!.map((h) => h.toLowerCase().trim());
  const col = (name: string) => headers.indexOf(name.toLowerCase());

  const promptIdx = col('prompt');
  if (promptIdx === -1) {
    throw new Error('CSV header must contain a "prompt" column.');
  }

  return rows.slice(1).map((cells, idx) => {
    const get = (name: string) => {
      const i = col(name);
      return i >= 0 ? (cells[i] ?? '').trim() : '';
    };
    const prompt = get('prompt');
    if (prompt.length < 3) {
      throw new Error(`CSV row ${idx + 2} has a missing or too-short prompt.`);
    }

    const type = normalizeQuestionType(get('type') || 'MCQ');
    const optionLetters = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
    const correctSet = new Set(
      (get('correctOptions') || 'A')
        .split('|')
        .map((s) => s.trim().toUpperCase())
        .filter(Boolean),
    );

    const options = optionLetters
      .map((letter) => {
        const label = get(`option${letter}`);
        if (!label) return null;
        return { label, isCorrect: correctSet.has(letter) };
      })
      .filter((x): x is { label: string; isCorrect: boolean } => Boolean(x));

    if (options.length < 2) {
      throw new Error(`CSV row ${idx + 2} must provide at least optionA and optionB.`);
    }

    const categorySlugRaw = get('categorySlug') || get('categoryName').toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const tagsRaw = get('tags');

    return {
      ...(categorySlugRaw ? { categorySlug: categorySlugRaw } : {}),
      type,
      difficulty: normalizeDifficulty(get('difficulty') || 'MEDIUM'),
      prompt,
      explanation: get('explanation') || null,
      points: Number(get('points')) || 100,
      timeLimitSec: Number(get('timeLimitSec')) || 30,
      tags: tagsRaw ? tagsRaw.split('|').map((t) => t.trim()).filter(Boolean) : [],
      options,
    };
  });
}

export function triggerFileDownload(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
