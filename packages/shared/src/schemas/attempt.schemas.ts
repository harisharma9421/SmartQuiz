import { z } from 'zod';

export const submitAttemptAnswerSchema = z.object({
  questionId: z.string().uuid('Invalid questionId'),
  selectedOptionIds: z.array(z.string().uuid()).min(1, 'Select at least one option').max(8),
  timeSpentSec: z.number().int().min(0).max(86400).default(0),
});

export type SubmitAttemptAnswerInput = z.infer<typeof submitAttemptAnswerSchema>;

export interface SanitizedOptionDto {
  id: string;
  label: string;
  orderIndex: number;
}

export interface SanitizedQuestionDto {
  id: string;
  type: 'MCQ' | 'TRUE_FALSE' | 'MULTI_SELECT';
  prompt: string;
  mediaUrl: string | null;
  points: number;
  timeLimitSec: number | null;
  options: SanitizedOptionDto[];
}
