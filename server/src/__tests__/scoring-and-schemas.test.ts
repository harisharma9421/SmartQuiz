import { describe, expect, it } from 'vitest';
import {
  calculateAttemptXp,
  calculateLevel,
  calculateLiveScore,
  createQuestionSchema,
  evaluateQuestionAnswer,
  getLevelProgress,
  registerSchema,
  xpRequiredForLevel,
} from '../shared/index.js';

describe('@quizpulse/shared scoring and level math', () => {
  it('computes levels and XP thresholds accurately', () => {
    expect(calculateLevel(0)).toBe(1);
    expect(calculateLevel(99)).toBe(1);
    expect(calculateLevel(100)).toBe(2);
    expect(calculateLevel(399)).toBe(2);
    expect(calculateLevel(400)).toBe(3);

    expect(xpRequiredForLevel(1)).toBe(0);
    expect(xpRequiredForLevel(2)).toBe(100);
    expect(xpRequiredForLevel(3)).toBe(400);

    const progress = getLevelProgress(250);
    expect(progress.level).toBe(2);
    expect(progress.currentLevelFloorXp).toBe(100);
    expect(progress.nextLevelXp).toBe(400);
    expect(progress.progressPct).toBe(50);
  });

  it('evaluates MCQ, TRUE_FALSE, and MULTI_SELECT uniformly without partial false positives', () => {
    expect(evaluateQuestionAnswer('MCQ', ['o1'], ['o1'])).toBe(true);
    expect(evaluateQuestionAnswer('MCQ', ['o1'], ['o1', 'o2'])).toBe(false);
    expect(evaluateQuestionAnswer('TRUE_FALSE', ['t1'], ['t2'])).toBe(false);
    expect(evaluateQuestionAnswer('MULTI_SELECT', ['a', 'c'], ['c', 'a'])).toBe(true);
    expect(evaluateQuestionAnswer('MULTI_SELECT', ['a', 'c'], ['a'])).toBe(false);
    expect(evaluateQuestionAnswer('MULTI_SELECT', ['a', 'c'], [])).toBe(false);
  });

  it('calculates authoritative live score with speed multiplier and capped streak bonus', () => {
    expect(
      calculateLiveScore({
        isCorrect: false,
        basePoints: 1000,
        totalDurationMs: 20000,
        remainingMs: 18000,
        newStreak: 0,
      }),
    ).toBe(0);

    expect(
      calculateLiveScore({
        isCorrect: true,
        basePoints: 1000,
        totalDurationMs: 20000,
        remainingMs: 20000,
        newStreak: 1,
      }),
    ).toBe(1000);

    expect(
      calculateLiveScore({
        isCorrect: true,
        basePoints: 1000,
        totalDurationMs: 20000,
        remainingMs: 0,
        newStreak: 8,
      }),
    ).toBe(750); // 500 base + capped 250 streak bonus
  });

  it('calculates self-paced attempt XP including pass and perfect bonuses', () => {
    expect(calculateAttemptXp({ correctCount: 10, totalQuestions: 10, passed: true })).toBe(245);
    expect(calculateAttemptXp({ correctCount: 0, totalQuestions: 10, passed: false })).toBe(25);
  });
});

describe('@quizpulse/shared Zod schemas', () => {
  it('blocks self-registration as ADMIN and normalizes email/username', () => {
    const parsed = registerSchema.parse({
      email: 'Student@Example.COM',
      username: 'Alice_99',
      displayName: 'Alice',
      password: 'Password1',
    });
    expect(parsed.email).toBe('student@example.com');
    expect(parsed.username).toBe('alice_99');
    expect(parsed.role).toBe('STUDENT');

    const adminAttempt = registerSchema.safeParse({
      email: 'a@b.com',
      username: 'admin1',
      displayName: 'Admin',
      password: 'Password1',
      role: 'ADMIN',
    });
    expect(adminAttempt.success).toBe(false);
  });

  it('enforces question option validity per QuestionType', () => {
    const badMcq = createQuestionSchema.safeParse({
      type: 'MCQ',
      prompt: 'Which is valid?',
      options: [
        { label: 'One', isCorrect: true },
        { label: 'Two', isCorrect: true },
      ],
    });
    expect(badMcq.success).toBe(false);

    const badTf = createQuestionSchema.safeParse({
      type: 'TRUE_FALSE',
      prompt: 'Earth orbits the Sun?',
      options: [
        { label: 'True', isCorrect: true },
        { label: 'False', isCorrect: false },
        { label: 'Maybe', isCorrect: false },
      ],
    });
    expect(badTf.success).toBe(false);

    const goodMulti = createQuestionSchema.safeParse({
      type: 'MULTI_SELECT',
      prompt: 'Select prime numbers',
      options: [
        { label: '2', isCorrect: true },
        { label: '3', isCorrect: true },
        { label: '4', isCorrect: false },
      ],
    });
    expect(goodMulti.success).toBe(true);
  });
});
