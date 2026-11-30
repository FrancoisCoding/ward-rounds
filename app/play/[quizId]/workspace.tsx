'use client';

import { QueryClient, QueryClientProvider, useMutation, useQuery, useQueryClient }
  from '@tanstack/react-query';
import { Check, ClipboardList, LockKeyhole, Timer } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import QuizCitations from '@/app/components/quiz-citations';
import { json, send } from '@/app/study/requests';
import { WARD_PASS_SCORE, type IAttemptView, type IWardMap } from '@/lib/ward-contract';

const panel = 'rounded-2xl border border-ward-line bg-ward-paper p-4 sm:p-6';

function WardMap({ quizId }: { quizId: string }) {
  const [timed, setTimed] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const pendingStart = useRef<{ wardIndex: number; requestId: string } | null>(null);
  const router = useRouter();
  const endpoint = `/api/quizzes/${quizId}/wards`;
  const map = useQuery({ queryKey: ['wards', quizId], queryFn: () => send<IWardMap>(endpoint) });
  const start = useMutation({
    mutationFn: (input: { wardIndex: number; requestId: string }) => send<{ id: string }>(
      endpoint, json('POST', { ...input, timed }),
    ),
    onSuccess: ({ id }) => {
      pendingStart.current = null;
      router.push(`/play/${quizId}?attempt=${id}`);
    },
  });
  const isReady = map.isSuccess;
  useEffect(() => {
    if (isReady) heading.current?.focus();
  }, [isReady]);

  if (map.isPending) return <p role="status">Opening ward map…</p>;
  if (map.isError) {
    return <p role="alert">{map.error.message} <Link href="/study">Study library</Link></p>;
  }

  function handleStart(wardIndex: number) {
    if (pendingStart.current?.wardIndex !== wardIndex) {
      pendingStart.current = { wardIndex, requestId: crypto.randomUUID() };
    }
    start.mutate(pendingStart.current);
  }

  return (
    <>
      <p className="eyebrow"><ClipboardList aria-hidden="true" /> Ward map</p>
      <h1 ref={heading} tabIndex={-1}>{map.data.title}</h1>
      <p className="capitalize text-ward-muted">{map.data.difficulty} difficulty</p>
      <p>Score {WARD_PASS_SCORE}% in a ward to unlock the next one.</p>
      {!map.data.wards.length && <p>This quiz has no playable questions. Review its sources.</p>}
      {map.data.wards.length > 0 && (
        <div className="mb-4">
          <label className="inline-flex min-h-11 cursor-pointer items-center gap-3 font-bold">
            <input type="checkbox" className="size-5 accent-ward-teal" checked={timed}
              aria-describedby="timer-description"
              onChange={event => setTimed(event.target.checked)} />
            Show an elapsed timer for new wards
          </label>
          <p id="timer-description" className="text-sm text-ward-muted">
            It includes time away. There is no time limit.
          </p>
        </div>
      )}
      {start.error && <p role="alert">{start.error.message}</p>}
      <ol className="grid gap-3 p-0 [list-style:none]">
        {map.data.wards.map(ward => (
          <li key={ward.index} className={`${panel} flex flex-wrap items-center
              justify-between gap-3`}>
            <div>
              <h2 className="text-xl">{ward.title}</h2>
              <p className="m-0 text-ward-muted">
                Ward {ward.index + 1} · {ward.questionCount}
                {ward.questionCount === 1 ? ' question' : ' questions'}
                {ward.bestScore !== null && ` · Best ${ward.bestScore}%`}
              </p>
            </div>
            {ward.activeAttemptId ? (
              <Link className="primary" href={`/play/${quizId}?attempt=${ward.activeAttemptId}`}>
                Resume ward
              </Link>
            ) : ward.isUnlocked ? (
              <button className="primary" onClick={() => handleStart(ward.index)}
                disabled={start.isPending}>
                {ward.bestScore !== null ? 'Retry ward' : 'Start ward'}
              </button>
            ) : (
              <span className="inline-flex items-center gap-2 text-ward-muted">
                <LockKeyhole aria-hidden="true" /> Locked
              </span>
            )}
          </li>
        ))}
      </ol>
    </>
  );
}

function ElapsedTimer({ startedAt }: { startedAt: string }) {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const update = () => setSeconds(Math.max(0, Math.floor(
      (Date.now() - Date.parse(startedAt)) / 1000,
    )));
    update();
    const interval = setInterval(update, 1000);
    return () => clearInterval(interval);
  }, [startedAt]);
  const value = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  return <span className="inline-flex items-center gap-2"><Timer aria-hidden="true" />
    <span role="timer" aria-label="Elapsed time" aria-live="off"
      className="tabular-nums">{value}</span></span>;
}

function WardQuestion({ attempt, isSaving, onAnswer, onNext }: {
  attempt: IAttemptView;
  isSaving: boolean;
  onAnswer: (choiceIds: string[], response: string) => void;
  onNext: () => void;
}) {
  const [choices, setChoices] = useState<string[]>([]);
  const [response, setResponse] = useState('');
  const promptRef = useRef<HTMLHeadingElement>(null);
  const feedbackRef = useRef<HTMLHeadingElement>(null);
  const { question, feedback } = attempt;
  const hasFeedback = Boolean(feedback);
  const isShort = question.format === 'short_response';
  const allowsMultiple = question.format === 'select_all';
  const canSubmit = isShort ? Boolean(response.trim()) : choices.length > 0;
  useEffect(() => (hasFeedback ? feedbackRef : promptRef).current?.focus(), [hasFeedback]);

  return (
    <>
      <section className={panel} aria-labelledby="ward-question">
        <div className="flex flex-wrap justify-between gap-2 text-ward-muted">
          <span>Question {attempt.cursor + 1} of {attempt.questionCount}</span>
          {attempt.timed && <ElapsedTimer startedAt={attempt.startedAt} />}
        </div>
        <progress className="mb-4" aria-label="Ward progress" max={attempt.questionCount}
          value={attempt.cursor + Number(hasFeedback)} />
        <h2 ref={promptRef} id="ward-question" tabIndex={-1}>{question.prompt}</h2>
        {allowsMultiple && <p>Select all that apply.</p>}
        <form onSubmit={event => {
          event.preventDefault();
          if (!isSaving && canSubmit && !feedback) onAnswer(choices, response.trim());
        }}>
          {isShort ? (
            <label className="mb-4 grid gap-2 font-bold">
              Your response
              <textarea aria-describedby="ward-question" value={feedback?.response ?? response}
                onChange={event => setResponse(event.target.value)}
                readOnly={hasFeedback || isSaving} maxLength={600} rows={4}
                className="w-full rounded-md border border-[#74887f] px-3 py-2 font-normal" />
            </label>
          ) : (
            <fieldset aria-labelledby="ward-question" disabled={hasFeedback}>
              {question.choices.map(choice => (
                <label key={choice.id} className="choice">
                  <input type={allowsMultiple ? 'checkbox' : 'radio'} name="ward-choice"
                    aria-disabled={isSaving || undefined}
                    checked={(feedback?.choiceIds ?? choices).includes(choice.id)}
                    onChange={event => {
                      if (isSaving) return;
                      const checked = event.target.checked;
                      setChoices(current => {
                        if (!allowsMultiple) return [choice.id];
                        return checked ? [...current, choice.id]
                          : current.filter(id => id !== choice.id);
                      });
                    }} />
                  <span>
                    {choice.text}
                    {feedback?.correctChoiceIds.includes(choice.id) && (
                      <small className="correct-label">Correct choice</small>
                    )}
                    {feedback?.choiceIds.includes(choice.id)
                      && !feedback.correctChoiceIds.includes(choice.id) && (
                      <small className="incorrect-label">Incorrect choice</small>
                    )}
                  </span>
                </label>
              ))}
            </fieldset>
          )}
          {!feedback && (
            <button className="primary" disabled={!canSubmit} aria-disabled={isSaving}>
              {isSaving ? 'Saving answer…' : 'Check answer'}
            </button>
          )}
        </form>
        {feedback && (
          <section className="feedback" aria-labelledby="ward-feedback"
            data-result={feedback.score >= WARD_PASS_SCORE ? 'correct' : 'incorrect'}>
            <h3 id="ward-feedback" ref={feedbackRef} tabIndex={-1}>
              {feedback.score === 100 ? 'Correct' : feedback.score === 0
                ? 'Not quite' : 'Partial credit'} · {Math.floor(feedback.score * 100) / 100}%
            </h3>
            <p>{feedback.score === 100 ? 'Clinical radar online.' : 'Every shift is practice.'}</p>
            <p>{feedback.rationale}</p>
            {feedback.rubric.length > 0 && (
              <ul className="list-disc pl-5">
                {feedback.rubric.map((grade, index) => (
                  <li key={index}>
                    <strong>{grade.criterion}</strong> · {grade.earned} of {grade.weight} points
                    <p>{grade.explanation}</p>
                  </li>
                ))}
              </ul>
            )}
            <p><strong>Test-taking tip</strong> {feedback.tip}</p>
            <QuizCitations citations={feedback.citations} />
            <button className="primary" onClick={onNext} disabled={isSaving}>
              {attempt.cursor + 1 === attempt.questionCount ? 'See results' : 'Next question'}
            </button>
          </section>
        )}
      </section>
    </>
  );
}

function WardResults({ attempt, quizId }: { attempt: IAttemptView; quizId: string }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);
  const passed = (attempt.score ?? 0) >= WARD_PASS_SCORE;
  return (
    <section className={panel} aria-labelledby="ward-result">
      <p className="eyebrow"><Check aria-hidden="true" /> Ward results</p>
      <h2 id="ward-result" ref={heading} tabIndex={-1}>
        {passed ? 'Ward cleared' : 'Keep practicing'}
      </h2>
      <p>{attempt.score}% · {passed ? 'Your progress is saved.'
        : `Reach ${WARD_PASS_SCORE}% to clear this ward.`}</p>
      <Link href={`/play/${quizId}`} className="primary">Return to ward map</Link>
    </section>
  );
}

function ActiveWard({ attemptId, quizId }: { attemptId: string; quizId: string }) {
  const endpoint = `/api/quiz-attempts/${attemptId}`;
  const client = useQueryClient();
  const key = ['attempt', attemptId];
  const attempt = useQuery({ queryKey: key, queryFn: () => send<IAttemptView>(endpoint) });
  const update = useMutation({
    mutationFn: (action: object) => send<IAttemptView>(endpoint, json('PATCH', action)),
    onSuccess: (saved) => {
      client.setQueryData(key, saved);
      if (saved.completedAt) void client.invalidateQueries({ queryKey: ['wards', quizId] });
    },
    onError: () => client.invalidateQueries({ queryKey: key }),
  });
  if (attempt.isPending) return <p role="status">Opening saved ward…</p>;
  if (attempt.isError) return <p role="alert">{attempt.error.message}</p>;
  const saved = attempt.data;
  if (saved.quizId !== quizId) return <p role="alert">This attempt belongs to another quiz.</p>;
  return (
    <>
      <p className="eyebrow">Ward {saved.wardIndex + 1}</p>
      <h1>{saved.title}</h1>
      {!saved.completedAt && <Link href={`/play/${quizId}`} className="toplink">Ward map</Link>}
      {update.error && <p role="alert">{update.error.message}</p>}
      {saved.completedAt ? <WardResults attempt={saved} quizId={quizId} /> : (
        <WardQuestion key={saved.question.id} attempt={saved} isSaving={update.isPending}
          onAnswer={(choiceIds, response) => update.mutate({
            action: 'answer', questionId: saved.question.id, choiceIds, response,
          })}
          onNext={() => update.mutate({ action: 'advance', questionId: saved.question.id })} />
      )}
    </>
  );
}

export default function WardWorkspace({ quizId, attemptId }: {
  quizId: string;
  attemptId: string | null;
}) {
  const [client] = useState(() => new QueryClient({
    defaultOptions: { queries: { retry: false } },
  }));
  return (
    <QueryClientProvider client={client}>
      {attemptId ? <ActiveWard quizId={quizId} attemptId={attemptId} />
        : <WardMap quizId={quizId} />}
    </QueryClientProvider>
  );
}
