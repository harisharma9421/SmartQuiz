export const Roles = ['STUDENT', 'INSTRUCTOR', 'ADMIN'] as const;
export type Role = (typeof Roles)[number];

export const UserStatuses = ['ACTIVE', 'SUSPENDED'] as const;
export type UserStatus = (typeof UserStatuses)[number];

export const Difficulties = ['EASY', 'MEDIUM', 'HARD'] as const;
export type Difficulty = (typeof Difficulties)[number];

export const QuizStatuses = ['DRAFT', 'PUBLISHED', 'ARCHIVED'] as const;
export type QuizStatus = (typeof QuizStatuses)[number];

export const QuestionTypes = ['MCQ', 'TRUE_FALSE', 'MULTI_SELECT'] as const;
export type QuestionType = (typeof QuestionTypes)[number];

export const AttemptStatuses = ['IN_PROGRESS', 'SUBMITTED', 'EXPIRED', 'ABANDONED'] as const;
export type AttemptStatus = (typeof AttemptStatuses)[number];

export const LiveSessionStatuses = [
  'LOBBY',
  'IN_PROGRESS',
  'PAUSED',
  'COMPLETED',
  'CANCELLED',
] as const;
export type LiveSessionStatus = (typeof LiveSessionStatuses)[number];

export const XpSourceTypes = [
  'ATTEMPT_COMPLETION',
  'LIVE_SESSION',
  'ACHIEVEMENT_BONUS',
  'STREAK_BONUS',
  'ADMIN_ADJUSTMENT',
] as const;
export type XpSourceType = (typeof XpSourceTypes)[number];

export const NotificationTypes = [
  'QUIZ_PUBLISHED',
  'ACHIEVEMENT_UNLOCKED',
  'SESSION_INVITE',
  'REPORT_RESOLVED',
  'SYSTEM_ANNOUNCEMENT',
] as const;
export type NotificationType = (typeof NotificationTypes)[number];

export const ReportTargetTypes = ['QUIZ', 'QUESTION', 'USER'] as const;
export type ReportTargetType = (typeof ReportTargetTypes)[number];

export const ReportStatuses = ['OPEN', 'UNDER_REVIEW', 'RESOLVED', 'DISMISSED'] as const;
export type ReportStatus = (typeof ReportStatuses)[number];
