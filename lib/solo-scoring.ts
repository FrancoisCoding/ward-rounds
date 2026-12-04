import {
  isGroupedQuestion, responseGroups, type IQuizQuestion, type TGroupedQuestion,
} from './quiz-contract';

export const POINTS_FOR_CORRECT_ANSWER = 100;
export const MAX_SPEED_POINTS = 100;

export type TScoredFormat = Exclude<IQuizQuestion['format'], 'short_response'>;
type TLegacyScoredFormat = 'multiple_choice' | 'select_all';

const speedWindowsMs: Record<TScoredFormat, number> = {
  multiple_choice: 30_000,
  select_all: 45_000,
  cloze: 60_000,
  medication: 60_000,
  bow_tie: 90_000,
};

function scoreFraction(format: TScoredFormat, fraction: number, elapsedMs: number | null) {
  const window = speedWindowsMs[format];
  const remaining = elapsedMs === null ? 0 : Math.max(0, window - Math.max(0, elapsedMs));
  return {
    accuracyPoints: Math.round(10_000 * fraction) / 100,
    speedPoints: fraction === 1 ? Math.floor(MAX_SPEED_POINTS * remaining / window) : 0,
  };
}

/** Keep the legacy all-or-nothing scoring policy for saved quizzes. */
export function scoreSelectedAnswer(format: TLegacyScoredFormat, selectedIds: string[],
  correctIds: string[], elapsedMs: number | null) {
  const selected = new Set(selectedIds);
  const isCorrect = selected.size > 0 && selected.size === selectedIds.length
    && selected.size === correctIds.length && correctIds.every(id => selected.has(id));
  return scoreFraction(format, Number(isCorrect), elapsedMs);
}

/** Check response shape independently of correctness and score. */
export function canSubmitChoices(
  question: TGroupedQuestion | { format: TLegacyScoredFormat | 'short_response' },
  ids: string[],
) {
  if (!ids.length || new Set(ids).size !== ids.length) return false;
  switch (question.format) {
    case 'multiple_choice': return ids.length === 1;
    case 'select_all': return true;
    case 'short_response': return false;
    case 'medication':
    case 'cloze':
    case 'bow_tie': {
      const groups = responseGroups(question);
      return groups.every(group =>
        group.choices.filter(choice => ids.includes(choice.id)).length === group.selectionCount)
        && ids.every(id => groups.some(group => group.choices.some(choice => choice.id === id)));
    }
  }
}

/** Grade a published item deterministically. Invalid selections are rejected. */
export function gradeWardAnswer(question: IQuizQuestion, ids: string[],
  elapsedMs: number | null, formatVersion?: 2) {
  if (question.format === 'short_response' || !canSubmitChoices(question, ids)) return null;
  const choices = isGroupedQuestion(question)
    ? responseGroups(question).flatMap(group => group.choices) : question.choices;
  if (ids.some(id => !choices.some(choice => choice.id === id))) return null;
  if (question.format === 'multiple_choice'
    || (question.format === 'select_all' && formatVersion !== 2)) {
    return scoreSelectedAnswer(question.format, ids, question.correctChoiceIds, elapsedMs);
  }
  const correct = ids.filter(id => question.correctChoiceIds.includes(id)).length;
  const earned = question.format === 'select_all' ? Math.max(0, 2 * correct - ids.length) : correct;
  return scoreFraction(question.format, earned / question.correctChoiceIds.length, elapsedMs);
}
