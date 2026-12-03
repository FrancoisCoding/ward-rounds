import type { Ref } from 'react';
import type { IAttemptView } from '@/lib/ward-contract';
import { AnswerBreakdown } from './answer-breakdown';
import QuizCitations from './quiz-citations';
import { Button } from './ui/button';

/** Reveal the complete clinical sequence only after its final answer is saved. */
export function QuizCaseReview({
  items,
  headingRef,
  onNext,
  isSaving,
  isLast,
}: {
  items: NonNullable<IAttemptView['caseReview']>;
  headingRef: Ref<HTMLHeadingElement>;
  onNext: () => void;
  isSaving: boolean;
  isLast: boolean;
}) {
  return (
    <section aria-labelledby="case-review-heading" className="mt-5 grid gap-4">
      <h3 id="case-review-heading" ref={headingRef} tabIndex={-1}>
        Case review
      </h3>
      {items.map(({ question, feedback }, index) => (
        <article key={question.id} className="rounded-lg border border-border bg-card p-4">
          <h4 className="mt-0 text-lg">
            {['Priority action', 'Diagnosis', 'Continued care'][index]}
          </h4>
          <p>{question.prompt}</p>
          <p className="font-semibold">
            {Math.round(feedback.score)} accuracy points
            {feedback.speedPoints != null && ' · ' + feedback.speedPoints + ' speed points'}
          </p>
          {feedback.breakdown ? (
            <AnswerBreakdown breakdown={feedback.breakdown} />
          ) : (
            <>
              <p>
                <strong>Your answer:</strong>{' '}
                {question.choices
                  .filter((choice) => feedback.choiceIds.includes(choice.id))
                  .map((choice) => choice.text)
                  .join('; ')}
              </p>
              <p>
                <strong>Correct:</strong>{' '}
                {question.choices
                  .filter((choice) => feedback.correctChoiceIds.includes(choice.id))
                  .map((choice) => choice.text)
                  .join('; ')}
              </p>
            </>
          )}
          <p>{feedback.rationale}</p>
          <p>
            <strong>Study tip:</strong> {feedback.tip}
          </p>
          <QuizCitations citations={feedback.citations} />
        </article>
      ))}
      <Button className="min-h-11 justify-self-start" onClick={onNext} disabled={isSaving}>
        {isLast ? 'See results' : 'Next question'}
      </Button>
    </section>
  );
}
