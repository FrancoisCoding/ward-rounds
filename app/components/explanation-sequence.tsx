'use client';

import { useId, useState, type ReactNode } from 'react';
import type { IAttemptView, TAttemptQuestion } from '@/lib/ward-contract';
import { parseClozePrompt } from '@/lib/cloze-prompt';
import { AnswerBreakdown } from './answer-breakdown';
import { Button } from './ui/button';

interface IExplanationSequenceProps {
  question: TAttemptQuestion;
  feedback: NonNullable<IAttemptView['feedback']>;
  rationale?: ReactNode;
}

/** Emphasize authored context, saved decisions, and rationale without generating clinical facts. */
export function ExplanationSequence({ question, feedback, rationale }: IExplanationSequenceProps) {
  const headingId = useId();
  const [replay, setReplay] = useState(0);
  const chart = question.caseStudy ?? (question.format === 'bow_tie' ? question.bowTie : null);
  const updates =
    question.caseUpdates ?? (question.caseStudy?.update ? [question.caseStudy.update] : []);
  const prompt =
    question.format === 'cloze'
      ? parseClozePrompt(question.prompt, question.blanks)
          .parts.map((part) => (part.type === 'text' ? part.text : 'Blank ' + (part.index + 1)))
          .join('')
      : question.prompt;
  return (
    <section className="my-4" aria-labelledby={headingId}>
      <h4 id={headingId} className="text-lg">
        Connect the clinical reasoning
      </h4>
      <div className={'clinical-sequence grid gap-3' + (replay % 2 ? ' clinical-replay' : '')}>
        <div className="clinical-step rounded-lg border border-border bg-card p-3">
          <p className="mt-0 text-xs font-bold uppercase tracking-wide text-primary">
            1 · {chart ? 'Patient cues' : 'Question context'}
          </p>
          <p className="m-0 whitespace-pre-wrap wrap-anywhere">
            {chart ? chart.assessment : question.format === 'medication'
              ? question.medication.name + ' · ' + prompt : prompt}
          </p>
          {chart && <p className="mb-0 whitespace-pre-wrap wrap-anywhere">{chart.notes}</p>}
          {updates.map((update) => (
            <p key={update} className="mb-0">
              {update}
            </p>
          ))}
        </div>
        <div className="clinical-step min-w-0 rounded-lg border border-border bg-card p-3">
          <p className="mt-0 text-xs font-bold uppercase tracking-wide text-primary">
            2 · Decision
          </p>
          {feedback.breakdown ? (
            <AnswerBreakdown breakdown={feedback.breakdown} />
          ) : (
            <dl className="m-0 grid gap-2 text-sm">
              <div>
                <dt className="font-semibold">Your answer</dt>
                <dd className="m-0 wrap-anywhere">
                  {question.choices
                    .filter((choice) => feedback.choiceIds.includes(choice.id))
                    .map((choice) => choice.text)
                    .join('; ') || feedback.response}
                </dd>
              </div>
              <div>
                <dt className="font-semibold">Correct answer</dt>
                <dd className="m-0 wrap-anywhere">
                  {question.choices
                    .filter((choice) => feedback.correctChoiceIds.includes(choice.id))
                    .map((choice) => choice.text)
                    .join('; ')}
                </dd>
              </div>
            </dl>
          )}
        </div>
        <div className="clinical-step rounded-lg border border-border bg-card p-3">
          <p className="mt-0 text-xs font-bold uppercase tracking-wide text-primary">
            3 · Rationale
          </p>
          {rationale ?? <p className="m-0">{feedback.rationale}</p>}
        </div>
      </div>
      <Button
        type="button"
        variant="link"
        className="mt-2 min-h-11"
        onClick={() => setReplay((current) => current + 1)}
      >
        Replay explanation
      </Button>
    </section>
  );
}
