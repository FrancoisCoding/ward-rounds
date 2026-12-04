import { Check, X } from 'lucide-react';
import type { TAnswerBreakdown } from '@/lib/ward-contract';

function AnswerList({ label, answers }: { label: string; answers: string[] }) {
  return (
    <div className="min-w-0 break-words">
      <dt className="font-semibold">{label}</dt>
      <dd className="m-0">
        {answers.length <= 1 ? answers[0] ?? 'None' : (
          <ul className="m-0 list-disc pl-4">{answers.map((answer, index) => (
            <li key={index}>{answer}</li>
          ))}</ul>
        )}
      </dd>
    </div>
  );
}

/** Show the outcome of each blank or group, or the deduction for a select-all item. */
export function AnswerBreakdown({ breakdown }: { breakdown: TAnswerBreakdown }) {
  if (breakdown.type === 'groups') {
    return (
      <ol aria-label="Answers by group" className="my-3 grid list-none gap-2 p-0">
        {breakdown.groups.map(group => {
          const Icon = group.earned === group.possible ? Check : X;
          return (
            <li key={group.id} className="rounded-lg border border-ward-line bg-card p-3">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <strong>{group.label}</strong>
                <span className={`flex items-center gap-1 text-sm font-semibold
                  ${group.earned === group.possible ? 'text-primary' : 'text-foreground'}`}>
                  <Icon aria-hidden="true" className="size-4" />
                  {group.earned} of {group.possible} earned
                </span>
              </div>
              <dl className="m-0 grid gap-2 text-sm sm:grid-cols-2">
                <AnswerList label={group.submitted.length > 1 ? 'Your answers' : 'Your answer'}
                  answers={group.submitted} />
                <AnswerList label={group.correct.length > 1 ? 'Correct answers' : 'Correct answer'}
                  answers={group.correct} />
              </dl>
            </li>
          );
        })}
      </ol>
    );
  }

  return (
    <div className="my-3 rounded-lg border border-ward-line bg-card p-3 text-sm">
      <dl className="m-0 grid gap-2 sm:grid-cols-3">
        <AnswerList label="Correct selections" answers={breakdown.correct} />
        <AnswerList label="Incorrect selections" answers={breakdown.incorrect} />
        <AnswerList label="Missed correct choices" answers={breakdown.missed} />
      </dl>
      <p className="mb-0 mt-3">
        {breakdown.isAllOrNothing ? 'This quiz awards credit only for an exact match.'
          : `${breakdown.correct.length} correct − ${breakdown.deductions} incorrect (minimum 0).`}
        {' '}<strong>{breakdown.earned} of {breakdown.possible} earned.</strong>
      </p>
    </div>
  );
}
