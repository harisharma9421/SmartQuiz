import type { AttemptStatus, Difficulty, QuestionType, QuizStatus } from './enums.js';

export interface QuizSummaryDto {
  id: string;
  title: string;
  slug: string;
  description: string | null;
  difficulty: Difficulty;
  status: QuizStatus;
  isPublic: boolean;
  timeLimitSec: number | null;
  defaultQuestionTimeSec: number;
  passingScorePct: number;
  maxAttempts: number | null;
  shuffleQuestions: boolean;
  shuffleOptions: boolean;
  showExplanations: boolean;
  tags: string[];
  questionCount: number;
  totalPoints: number;
  attemptCount: number;
  category: {
    id: string;
    name: string;
    slug: string;
    colorHex: string | null;
  };
  creator: {
    id: string;
    username: string;
    displayName: string;
  };
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface EditorOptionDto {
  id: string;
  label: string;
  isCorrect: boolean;
  orderIndex: number;
}

export interface EditorQuestionDto {
  id: string;
  quizId: string;
  bankItemId: string | null;
  type: QuestionType;
  prompt: string;
  explanation: string | null;
  mediaUrl: string | null;
  points: number;
  timeLimitSec: number | null;
  orderIndex: number;
  options: EditorOptionDto[];
}

export interface QuestionBankItemDto {
  id: string;
  ownerId: string;
  categoryId: string;
  categoryName: string;
  type: QuestionType;
  difficulty: Difficulty;
  prompt: string;
  explanation: string | null;
  mediaUrl: string | null;
  defaultPoints: number;
  defaultTimeLimitSec: number;
  tags: string[];
  options: Array<{ id: string; label: string; isCorrect: boolean; orderIndex: number }>;
  createdAt: string;
}

export interface ActiveAttemptDto {
  id: string;
  quizId: string;
  quizTitle: string;
  quizDifficulty: Difficulty;
  status: AttemptStatus;
  totalQuestions: number;
  maxScore: number;
  startedAt: string;
  expiresAt: string | null;
  remainingSec: number | null;
  questions: Array<{
    id: string;
    type: QuestionType;
    prompt: string;
    mediaUrl: string | null;
    points: number;
    timeLimitSec: number | null;
    options: Array<{ id: string; label: string; orderIndex: number }>;
  }>;
  savedAnswers: Record<string, string[]>;
}

export interface AttemptSummaryDto {
  id: string;
  quizId: string;
  quizTitle: string;
  categoryName: string;
  status: AttemptStatus;
  score: number;
  maxScore: number;
  correctCount: number;
  totalQuestions: number;
  accuracyPct: number;
  passed: boolean;
  xpAwarded: number;
  startedAt: string;
  expiresAt: string | null;
  submittedAt: string | null;
  durationSec: number | null;
}

export interface AttemptReviewDto extends AttemptSummaryDto {
  showExplanations: boolean;
  items: Array<{
    questionId: string;
    type: QuestionType;
    prompt: string;
    points: number;
    explanation: string | null;
    selectedOptionIds: string[];
    correctOptionIds: string[];
    isCorrect: boolean;
    pointsAwarded: number;
    options: Array<{ id: string; label: string; isCorrect: boolean }>;
  }>;
}

export interface GamificationSummaryDto {
  totalXp: number;
  level: number;
  currentLevelFloorXp: number;
  nextLevelXp: number;
  progressPct: number;
  streak: {
    currentStreak: number;
    longestStreak: number;
    lastActivityDate: string | null;
  };
  achievements: Array<{
    id: string;
    code: string;
    name: string;
    description: string;
    icon: string;
    xpReward: number;
    unlocked: boolean;
    unlockedAt: string | null;
  }>;
}

export interface XpTransactionDto {
  id: string;
  sourceType: string;
  amount: number;
  description: string;
  createdAt: string;
}

export interface LeaderboardRowDto {
  rank: number;
  userId: string;
  username: string;
  displayName: string;
  totalXp: number;
  level: number;
}

export interface NotificationDto {
  id: string;
  type: string;
  title: string;
  body: string;
  actionUrl: string | null;
  isRead: boolean;
  createdAt: string;
}
