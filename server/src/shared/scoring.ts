import type { QuestionType } from './enums.js';

/**
 * Computes deterministic scholar level from cumulative XP.
 * Level 1: 0–99 XP, Level 2: 100–399 XP, Level 3: 400–899 XP, etc.
 */
export function calculateLevel(totalXp: number): number {
  const safeXp = Math.max(0, Math.floor(totalXp));
  return Math.floor(Math.sqrt(safeXp / 100)) + 1;
}

/**
 * Returns the cumulative XP threshold required to reach the given level.
 */
export function xpRequiredForLevel(level: number): number {
  if (level <= 1) return 0;
  return Math.pow(level - 1, 2) * 100;
}

/**
 * Returns XP progress metrics within the current level band.
 */
export function getLevelProgress(totalXp: number): {
  level: number;
  currentLevelFloorXp: number;
  nextLevelXp: number;
  progressPct: number;
} {
  const safeXp = Math.max(0, Math.floor(totalXp));
  const level = calculateLevel(safeXp);
  const currentLevelFloorXp = xpRequiredForLevel(level);
  const nextLevelXp = xpRequiredForLevel(level + 1);
  const span = Math.max(1, nextLevelXp - currentLevelFloorXp);
  const progressPct = Math.min(100, Math.round(((safeXp - currentLevelFloorXp) / span) * 100));
  return { level, currentLevelFloorXp, nextLevelXp, progressPct };
}

/**
 * Evaluates whether the selected option IDs exactly match the correct option IDs.
 * Works uniformly for MCQ, TRUE_FALSE, and MULTI_SELECT.
 */
export function evaluateQuestionAnswer(
  type: QuestionType,
  correctOptionIds: readonly string[],
  selectedOptionIds: readonly string[],
): boolean {
  if (correctOptionIds.length === 0 || selectedOptionIds.length === 0) {
    return false;
  }

  const uniqueSelected = new Set(selectedOptionIds);
  const uniqueCorrect = new Set(correctOptionIds);

  if (type !== 'MULTI_SELECT' && uniqueSelected.size !== 1) {
    return false;
  }

  if (uniqueSelected.size !== uniqueCorrect.size) {
    return false;
  }

  for (const id of uniqueCorrect) {
    if (!uniqueSelected.has(id)) {
      return false;
    }
  }
  return true;
}

/**
 * Computes authoritative live multiplayer score with speed and streak bonuses.
 */
export function calculateLiveScore(params: {
  isCorrect: boolean;
  basePoints: number;
  totalDurationMs: number;
  remainingMs: number;
  newStreak: number;
}): number {
  if (!params.isCorrect) {
    return 0;
  }

  const safeBase = Math.max(0, params.basePoints);
  const duration = Math.max(1, params.totalDurationMs);
  const clampedRemaining = Math.max(0, Math.min(params.remainingMs, duration));
  const remainingRatio = clampedRemaining / duration;

  // 50% base for correctness + up to 50% linear speed bonus
  const speedMultiplier = 0.5 + 0.5 * remainingRatio;
  const streakBonus = Math.min(Math.max(0, params.newStreak - 1), 5) * 50;

  return Math.round(safeBase * speedMultiplier) + streakBonus;
}

/**
 * Computes XP awarded for a completed self-paced quiz attempt.
 */
export function calculateAttemptXp(params: {
  correctCount: number;
  totalQuestions: number;
  passed: boolean;
}): number {
  const baseXp = 25;
  const perCorrectXp = params.correctCount * 15;
  const passBonus = params.passed ? 30 : 0;
  const perfectBonus =
    params.totalQuestions > 0 && params.correctCount === params.totalQuestions ? 40 : 0;
  return baseXp + perCorrectXp + passBonus + perfectBonus;
}
