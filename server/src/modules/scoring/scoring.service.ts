import {
  calculateAttemptXp,
  calculateLevel,
  calculateLiveScore,
  evaluateQuestionAnswer,
  type QuestionType,
} from '../../shared/index.js';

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
