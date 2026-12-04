'use client';

import { useMutation } from '@tanstack/react-query';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Button } from '@/app/components/ui/button';
import { Card, CardContent, CardHeader } from '@/app/components/ui/card';
import { Progress } from '@/app/components/ui/progress';
import { WardCloze } from '@/app/components/ward-cloze';
import { ElapsedTimer } from '@/app/components/ward-question';
import { AnswerBreakdown } from '@/app/components/answer-breakdown';
import QuizCitations from '@/app/components/quiz-citations';
import { json, send } from '@/app/study/requests';
import type { TActivityAction } from '@/lib/study-activities';
import { canSubmitChoices } from '@/lib/solo-scoring';
import { isGroupedQuestion, responseGroups } from '@/lib/quiz-contract';
import {
  scenarioViewSchema,
  type TActivityDetail,
  type TScenarioView,
} from '@/lib/study-activity-views';

const stages = ['Priority action', 'Diagnosis', 'Continued care'];

function ScenarioQuestion({
  view,
  isSaving,
  onAnswer,
  onPause,
}: {
  view: TScenarioView;
  isSaving: boolean;
  onAnswer: (choices: string[]) => void;
  onPause: () => void;
}) {
  const [selected, setSelected] = useState<string[]>([]);
  const heading = useRef<HTMLHeadingElement>(null);
  const question = view.question;
  useEffect(() => heading.current?.focus(), []);
  if (!question) return null;
  const groups = isGroupedQuestion(question)
    ? responseGroups(question)
    : [
        {
          id: 'options',
          label: question.format === 'select_all' ? 'Select all that apply' : 'Choose one answer',
          choices: question.choices,
          selectionCount: question.format === 'multiple_choice' ? 1 : 7,
        },
      ];
  const isDisabled = isSaving || view.isPaused;
  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!isDisabled && question && canSubmitChoices(question, selected)) onAnswer(selected);
  }
  return (
    <Card>
      <CardHeader className="gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
          <span>
            Stage {view.cursor + 1} of 3 · {stages[view.cursor]}
          </span>
          {view.timed && (
            <ElapsedTimer
              elapsedAtRead={view.elapsedMs}
              paused={isDisabled}
              elapsedMs={view.isPaused ? view.elapsedMs : null}
            />
          )}
        </div>
        <Progress value={(view.cursor / 3) * 100} aria-label="Case progress" />
        <h2 tabIndex={-1} ref={heading} className="m-0 text-2xl">
          {question.format === 'cloze' ? 'Complete the clinical statement' : question.prompt}
        </h2>
      </CardHeader>
      <CardContent>
        {view.timed && (
          <Button variant="outline" className="mb-3 min-h-11" disabled={isSaving} onClick={onPause}>
            {view.isPaused ? 'Resume timer' : 'Pause timer'}
          </Button>
        )}
        {view.isPaused && <p role="status">Timer paused. Resume to answer.</p>}
        {question.format === 'medication' && (
          <p className="rounded-lg bg-ward-mint p-3 font-semibold">Medication: {question.medication.name}</p>
        )}
        {question.format === 'bow_tie' && (
          <aside className="mb-4 rounded-md bg-muted p-3">
            <p>{question.bowTie.assessment}</p>
            <p>{question.bowTie.notes}</p>
          </aside>
        )}
        <form aria-label="Answer case stage" onSubmit={handleSubmit} className="grid gap-4">
          {question.format === 'cloze' ? (
            <WardCloze
              question={question}
              selected={selected}
              isDisabled={isDisabled}
              hasFeedback={false}
              onSelect={(blank, value) =>
                setSelected((current) => [
                  ...current.filter((id) => !blank.choices.some((choice) => choice.id === id)),
                  ...(value ? [value] : []),
                ])
              }
            />
          ) : (
            groups.map((group) => (
              <fieldset key={group.id} className="grid gap-2" disabled={isDisabled}>
                <legend className="mb-2 font-semibold">
                  {group.label}
                  {isGroupedQuestion(question) && ' · Select ' + group.selectionCount}
                </legend>
                {group.choices.map((choice) => (
                  <label
                    key={choice.id}
                    className="flex min-h-12 cursor-pointer items-start gap-3 rounded-md border border-input
              bg-card p-3 text-sm has-checked:border-primary has-checked:bg-ward-mint"
                  >
                    <input
                      className="mt-1 accent-primary"
                      type={group.selectionCount === 1 ? 'radio' : 'checkbox'}
                      name={question.id + group.id}
                      checked={selected.includes(choice.id)}
                      onChange={() =>
                        setSelected((current) =>
                          current.includes(choice.id)
                            ? current.filter((id) => id !== choice.id)
                            : group.selectionCount === 1
                              ? [
                                  ...current.filter(
                                    (id) => !group.choices.some((option) => option.id === id),
                                  ),
                                  choice.id,
                                ]
                              : [...current, choice.id],
                        )
                      }
                    />
                    <span className="wrap-anywhere">{choice.text}</span>
                  </label>
                ))}
              </fieldset>
            ))
          )}
          <Button
            className="min-h-11 justify-self-start"
            disabled={isDisabled || !canSubmitChoices(question, selected)}
          >
            {isSaving
              ? 'Saving response…'
              : view.cursor === 2
                ? 'Submit and review case'
                : 'Submit and continue'}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

/** Play the fixed patient timeline and reveal feedback only after case completion. */
export function ScenarioPractice({
  detail,
  endpoint,
  onSaved,
}: {
  detail: TActivityDetail;
  endpoint: string;
  onSaved: () => void;
}) {
  const [view, setView] = useState<TScenarioView | null>(null);
  const [timed, setTimed] = useState(false);
  const request = useRef<{ caseId: string; id: string } | null>(null);
  const reviewHeading = useRef<HTMLHeadingElement>(null);
  const change = useMutation({
    mutationFn: (action: TActivityAction) =>
      send(endpoint, scenarioViewSchema, json('POST', action)),
    onSuccess: (result) => {
      setView(result);
      onSaved();
      request.current = null;
    },
  });
  useEffect(() => {
    if (view?.completed) reviewHeading.current?.focus();
  }, [view?.completed]);
  function handleStart(caseId: string) {
    if (request.current?.caseId !== caseId) request.current = { caseId, id: crypto.randomUUID() };
    change.mutate({ action: 'start', requestId: request.current.id, caseId, timed });
  }
  if (!view)
    return (
      <section aria-label="Patient scenarios" className="grid gap-4">
        <p className="rounded-lg bg-muted p-4 text-sm">
          Exam mode: answer all three stages before seeing scores or explanations. Every case
          follows a fixed, fictional timeline.
        </p>
        <label className="flex min-h-11 items-center gap-2">
          <input
            type="checkbox"
            checked={timed}
            onChange={(event) => setTimed(event.target.checked)}
          />{' '}
          Use count-up timer and speed points
        </label>
        {change.error && <p role="alert">{change.error.message}</p>}
        {detail.cases.map((item) => {
          const prior = detail.attempts.find(
            (attempt) => attempt.case_id === item.id && !attempt.completed,
          );
          return (
            <Card key={item.id}>
              <CardContent className="grid gap-3 pt-4">
                <h2 className="m-0 text-xl">{item.title}</h2>
                <p className="m-0 text-sm text-muted-foreground">
                  Priority action →{' '}
                  {item.diagnosisKind === 'nursing_diagnosis'
                    ? 'nursing diagnosis'
                    : 'medical condition'}{' '}
                  → continued care
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button disabled={change.isPending} onClick={() => handleStart(item.id)}>
                    Start case
                  </Button>
                  {prior && (
                    <Button
                      variant="outline"
                      disabled={change.isPending}
                      onClick={() => change.mutate({ action: 'attempt', attemptId: prior.id })}
                    >
                      Resume case
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          );
        })}
        {!!detail.attempts.length && (
          <section aria-label="Case history">
            <h2 className="text-xl">Recent case attempts</h2>
            <ul className="pl-5">
              {detail.attempts.map((attempt) => (
                <li key={attempt.id} className="mb-2">
                  {attempt.completed
                    ? Math.round(attempt.accuracy ?? 0) + '% accuracy'
                    : 'In progress — results locked'}
                  <Button
                    variant="link"
                    onClick={() => change.mutate({ action: 'attempt', attemptId: attempt.id })}
                  >
                    {attempt.completed ? 'Review case' : 'Resume attempt'}
                  </Button>
                </li>
              ))}
            </ul>
          </section>
        )}
      </section>
    );
  const review = view.review;
  return (
    <section className="grid gap-4" aria-label="Case practice">
      <Button
        variant="outline"
        className="justify-self-start min-h-11"
        onClick={() => setView(null)}
        disabled={change.isPending}
      >
        Back to cases
      </Button>
      <aside
        aria-label="Patient chart"
        className="rounded-xl border border-border bg-muted p-4 sm:p-5"
      >
        <h2 className="mt-0 text-xl">{view.title}</h2>
        <p>
          <strong>Assessment</strong> {view.assessment}
        </p>
        <p>
          <strong>Nursing notes</strong> {view.notes}
        </p>
        <p className="text-sm">
          Diagnosis task:{' '}
          {view.diagnosisKind === 'nursing_diagnosis' ? 'Nursing diagnosis' : 'Medical condition'}
        </p>
        {view.updates.map((update, index) => (
          <p key={index}>
            <strong>Authored update {index + 1}</strong> {update}
          </p>
        ))}
      </aside>
      {change.error && <p role="alert">{change.error.message}</p>}
      {!view.completed ? (
        <>
          <p className="m-0 text-sm text-muted-foreground">Explanations unlock after this case.</p>
          <ScenarioQuestion
            key={view.id + ':' + view.cursor}
            view={view}
            isSaving={change.isPending}
            onPause={() =>
              change.mutate({ action: view.isPaused ? 'resume' : 'pause', attemptId: view.id })
            }
            onAnswer={(choices) =>
              change.mutate({
                action: 'answer',
                attemptId: view.id,
                position: view.cursor,
                choices,
              })
            }
          />
        </>
      ) : (
        <>
          <h2 ref={reviewHeading} tabIndex={-1} className="text-2xl">
            Case review
          </h2>
          <p className="m-0 text-xl font-semibold">
            {Math.round((review ?? []).reduce((sum, item) => sum + item.accuracyPoints, 0) / 3)}%
            accuracy ·{' '}
            {(review ?? []).reduce((sum, item) => sum + item.accuracyPoints + item.speedPoints, 0)}{' '}
            total points
          </p>
          {review?.map((item) => {
            const choices = isGroupedQuestion(item.question)
              ? responseGroups(item.question).flatMap((group) => group.choices)
              : item.question.choices;
            return (
              <Card key={item.question.id}>
                <CardContent className="pt-4">
                  <h3>
                    {item.stage}: {item.question.prompt}
                  </h3>
                  <p>
                    {item.accuracyPoints} accuracy points · {item.speedPoints} speed points
                  </p>
                  <p>
                    <strong>Your selections:</strong>{' '}
                    {choices
                      .filter((choice) => item.choices.includes(choice.id))
                      .map((choice) => choice.text)
                      .join('; ')}
                  </p>
                  <p>
                    <strong>Correct:</strong>{' '}
                    {choices
                      .filter((choice) => item.question.correctChoiceIds.includes(choice.id))
                      .map((choice) => choice.text)
                      .join('; ')}
                  </p>
                  {item.breakdown && <AnswerBreakdown breakdown={item.breakdown} />}
                  <p>{item.question.rationale}</p>
                  <p>
                    <strong>Study tip:</strong> {item.question.tip}
                  </p>
                  <QuizCitations citations={item.question.citations} />
                </CardContent>
              </Card>
            );
          })}
          <Button
            className="justify-self-start"
            disabled={change.isPending}
            onClick={() => handleStart(view.caseId)}
          >
            Replay case
          </Button>
        </>
      )}
    </section>
  );
}
