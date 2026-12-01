import {
  calculateAttemptXp,
  calculateLevel,
  calculateLiveScore,
  evaluateQuestionAnswer,
  type QuestionType,
} from '@quizpulse/shared';

export const ScoringEngine = {
  evaluateQuestionAnswer(
    type: QuestionType,
    correctOptionIds: readonly string[],
    selectedOptionIds: readonly string[],
  ): boolean {
    return evaluateQuestionAnswer(type, correctOptionIds, selectedOptionIds);
  },

  calculateLiveScore,
  calculateAttemptXp,
  calculateLevel,
};
