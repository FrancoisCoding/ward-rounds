import { createHash } from 'node:crypto';
import type { IQuizQuestion } from '../quiz-contract';

/** Shuffle answers reproducibly while keeping position-dependent wording meaningful. */
export function orderQuizChoices(runId: string, question: Pick<IQuizQuestion, 'id' | 'prompt'>,
  choices: IQuizQuestion['choices']) {
  const positionDependent = /\b(?:above|below|first|last) (?:choice|answer|option)s?\b|\b(?:all|none|both|neither) of (?:the )?(?:above|below|these|them)\b|\b(?:options? [a-g]|[a-g] and [a-g])\b/i;
  if (positionDependent.test(question.prompt)
    || choices.some(choice => positionDependent.test(choice.text))) return choices;

  return choices.map(choice => ({
    choice,
    order: createHash('sha256').update(`${runId}:${question.id}:${choice.id}`).digest('hex'),
  })).sort((left, right) => left.order.localeCompare(right.order)).map(item => item.choice);
}
