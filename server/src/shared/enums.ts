export const Roles = ['STUDENT', 'INSTRUCTOR', 'ADMIN', 'SUPER_ADMIN'] as const;
export type Role = (typeof Roles)[number];

export const UserStatuses = ['ACTIVE', 'PENDING', 'APPROVED', 'REJECTED', 'SUSPENDED'] as const;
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

export const EducationStatuses = [
  'HIGH_SCHOOL',
  'UNDERGRADUATE',
  'GRADUATE',
  'POSTGRADUATE',
  'SELF_TAUGHT',
  'PROFESSIONAL',
  'EDUCATOR',
  'OTHER',
] as const;
export type EducationStatus = (typeof EducationStatuses)[number];

export const EDUCATION_STATUS_LABELS: Record<EducationStatus, string> = {
  HIGH_SCHOOL: 'High School Student',
  UNDERGRADUATE: 'Undergraduate / Bachelor’s',
  GRADUATE: 'Graduate / Master’s',
  POSTGRADUATE: 'Postgraduate / PhD',
  SELF_TAUGHT: 'Self-Taught Learner',
  PROFESSIONAL: 'Working Professional',
  EDUCATOR: 'Educator / Faculty',
  OTHER: 'Other',
};

export const GenderOptions = [
  'MALE',
  'FEMALE',
  'NON_BINARY',
  'PREFER_NOT_TO_SAY',
  'OTHER',
] as const;
export type GenderOption = (typeof GenderOptions)[number];

export const GENDER_LABELS: Record<GenderOption, string> = {
  MALE: 'Male',
  FEMALE: 'Female',
  NON_BINARY: 'Non-Binary',
  PREFER_NOT_TO_SAY: 'Prefer not to say',
  OTHER: 'Other',
};

export const ThemeModes = ['light', 'dark', 'system'] as const;
export type ThemeMode = (typeof ThemeModes)[number];
