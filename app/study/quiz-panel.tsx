'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { BookOpenCheck, LoaderCircle } from 'lucide-react';
import Link from 'next/link';
import { toast } from 'sonner';
import {
  difficulties, type IGeneratedQuiz, type IQuizJob, type TDifficulty,
} from '@/lib/quiz-contract';
import QuizCitations from '@/app/components/quiz-citations';
import { soloUrl } from '@/lib/solo-url';
import { json, send } from './requests';

const labels = {
  easy: 'Easy · Multiple choice',
  medium: 'Medium · Adds select-all-that-apply',
  hard: 'Hard · Adds short responses',
};
const statuses = {
  queued: 'Queued',
  processing: 'Reading sources and writing questions',
  completed: 'Ready',
  failed: 'Generation failed',
  cancelled: 'Cancelled',
};

function QuizPreview({ quiz }: { quiz: IGeneratedQuiz }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);

  return (
    <section className="mt-6 border-t border-ward-line pt-5" aria-labelledby="quiz-preview-heading">
      <h3 id="quiz-preview-heading" tabIndex={-1} ref={heading}>{quiz.title}</h3>
      <p className="text-ward-muted">{quiz.questions.length} sourced practice questions</p>
      {quiz.coverageNotes?.map(note => (
        <p key={note} className="text-ward-muted">{note}</p>
      ))}
      {quiz.questions.length === 0 && (
        <p>The selected sources did not support enough detail for a practice question.</p>
      )}
      {quiz.objectives.length > 0 && (
        <section className="mb-5" aria-labelledby="coverage-heading">
          <h4 className="mb-2" id="coverage-heading">Objective coverage</h4>
          <ul className="m-0 grid list-none gap-2 p-0">
            {quiz.objectives.map((objective, index) => (
              <li className="rounded-md bg-ward-mint px-3 py-2" key={index}>
                <strong>{objective.status === 'covered' ? 'Covered' : 'Coverage gap'}</strong>
                {' · '}{objective.title}
                <div className="text-ward-muted">{objective.detail}</div>
                {!!objective.questionIds.length && (
                  <div className="flex flex-wrap gap-2">
                    {quiz.questions.map((question, index) => objective.questionIds.includes(
                      question.id,
                    ) && (
                      <a key={question.id} href={`#quiz-${question.id}`}
                        className="text-ward-teal underline underline-offset-2">
                        Question {index + 1}
                      </a>
                    ))}
                  </div>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
      {quiz.sourceIssues.length > 0 && (
        <section className="mb-5" aria-labelledby="source-issues-heading">
          <h4 id="source-issues-heading">Sources to review</h4>
          <QuizCitations citations={quiz.sourceIssues.map(issue => issue.citation)} />
        </section>
      )}
      <ol className="mb-5 list-decimal space-y-2 pl-6">
        {quiz.questions.map(question => (
          <li id={`quiz-${question.id}`} key={question.id} tabIndex={-1}
            className="rounded-md border border-ward-line px-3">
            <details>
              <summary className="min-h-11 cursor-pointer py-2 font-bold">
                {question.prompt}
              </summary>
              <p className="text-ward-muted">{question.topic} · {question.skill}</p>
              {question.originalPrompt && question.originalPrompt !== question.prompt && (
                <p><strong>Instructor wording</strong> {question.originalPrompt}</p>
              )}
              {question.choices.length > 0 && (
                <ul className="list-disc pl-5">
                  {question.choices.map(choice => (
                    <li key={choice.id}>
                      {choice.text}
                      {question.correctChoiceIds.includes(choice.id) && <strong> · Correct</strong>}
                    </li>
                  ))}
                </ul>
              )}
              {question.rubric.length > 0 && (
                <ul className="list-disc pl-5">
                  {question.rubric.map(item => (
                    <li key={item.criterion}>{item.criterion} ({item.weight}%)</li>
                  ))}
                </ul>
              )}
              <p>{question.rationale}</p>
              <p><strong>Test-taking tip</strong> {question.tip}</p>
              <QuizCitations citations={question.citations} />
            </details>
          </li>
        ))}
      </ol>
      {quiz.supplemental.length > 0 && (
        <section aria-labelledby="supplement-heading">
          <h4 id="supplement-heading">Additional study material</h4>
          {quiz.supplemental.map((item, index) => (
            <div key={index}>
              <p><strong>{item.title}</strong> {item.detail}</p>
              <QuizCitations citations={item.citations} />
            </div>
          ))}
        </section>
      )}
    </section>
  );
}

function isActive(job: IQuizJob) {
  return job.status === 'queued' || job.status === 'processing';
}

export default function QuizPanel({ setId, selectedCount, selectedTextCount }: {
  setId: string;
  selectedCount: number;
  selectedTextCount: number;
}) {
  const [difficulty, setDifficulty] = useState<TDifficulty>('easy');
  const [openQuizId, setOpenQuizId] = useState<string | null>(null);
  const requestId = useRef<string | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const lastRecovery = useRef<{ id: string; at: number } | null>(null);
  const [recoveryFailure, setRecoveryFailure] = useState<{ id: string; message: string } | null>(
    null,
  );
  const client = useQueryClient();
  const endpoint = `/api/study-sets/${setId}/quizzes`;
  const jobKey = ['quiz-jobs', setId];
  const jobs = useQuery({
    queryKey: jobKey,
    queryFn: () => send<IQuizJob[]>(endpoint),
    refetchInterval: query => query.state.data?.some(isActive) ? 3500 : false,
  });
  const preview = useQuery({
    queryKey: ['quiz-preview', setId, openQuizId],
    queryFn: () => send<{ quiz: IGeneratedQuiz }>(`${endpoint}?quiz=${openQuizId}`),
    enabled: Boolean(openQuizId),
  });
  const generate = useMutation({
    mutationFn: (requestId: string) => send<{ id: string }>(
      endpoint, json('POST', { difficulty, requestId }),
    ),
    onSuccess: () => {
      requestId.current = null;
      return client.invalidateQueries({ queryKey: jobKey });
    },
  });
  const manageQuiz = useMutation({
    mutationFn: ({ id, action }: { id: string; action: 'cancel' | 'delete' | 'retry' }) =>
      send(endpoint, json('PATCH', { id, action })),
    onSuccess: (_result, { id, action }) => {
      if (id === openQuizId) setOpenQuizId(null);
      client.removeQueries({ queryKey: ['quiz-preview', setId, id] });
      const notices = {
        cancel: 'Quiz generation cancelled.', delete: 'Quiz deleted.', retry: 'Retry queued.',
      };
      toast.success(notices[action]);
    },
    onError: error => toast.error(error.message, { duration: 7000 }),
    onSettled: async (_result, error) => {
      await client.invalidateQueries({ queryKey: jobKey });
      if (!error) heading.current?.focus();
    },
  });
  const activeJob = jobs.data?.find(isActive);
  const recoveryError = recoveryFailure?.id === activeJob?.id ? recoveryFailure?.message : null;
  const isRetrying = manageQuiz.isPending && manageQuiz.variables?.action === 'retry';
  const isGenerating = generate.isPending || isRetrying || Boolean(activeJob && !recoveryError);
  const canGenerate = selectedTextCount > 0 && selectedCount <= 24
    && !generate.isPending && !activeJob && !manageQuiz.isPending;

  function handleManageQuiz(id: string, action: 'cancel' | 'delete' | 'retry') {
    const confirmed = action !== 'delete'
      || window.confirm('Delete this quiz? This also deletes its saved attempts and scores.');
    if (!confirmed) return;
    manageQuiz.mutate({ id, action });
  }

  useEffect(() => {
    if (!activeJob) return;
    const now = Date.now();
    const age = now - Date.parse(activeJob.updated_at);
    if (age < (activeJob.status === 'queued' ? 15_000 : 125_000)) return;
    if (lastRecovery.current?.id === activeJob.id && now - lastRecovery.current.at < 45_000) return;
    lastRecovery.current = { id: activeJob.id, at: now };
    const { id } = activeJob;
    void send(endpoint, json('PATCH', { id, action: 'resume' })).then(
      () => setRecoveryFailure(null),
      (error: Error) => setRecoveryFailure({ id, message: error.message }),
    );
  }, [activeJob, endpoint, jobs.dataUpdatedAt]);

  return (
    <section className="rounded-2xl border border-ward-line bg-ward-paper p-4 sm:p-6"
      aria-labelledby="generation-heading">
      <p className="eyebrow"><BookOpenCheck aria-hidden="true" /> Quiz generation</p>
      <h2 id="generation-heading" ref={heading} tabIndex={-1}>Build a practice quiz</h2>
      <p className="text-ward-muted">Uses extracted text from your selected sources.</p>
      <form className="flex flex-wrap items-end gap-3" onSubmit={event => {
        event.preventDefault();
        if (canGenerate) {
          requestId.current ??= crypto.randomUUID();
          generate.mutate(requestId.current);
        }
      }}>
        <label className="grid min-w-0 gap-1.5 text-sm font-bold">
          Difficulty
          <select className="min-h-11 max-w-full rounded-md border border-[#74887f] px-3 py-2"
            value={difficulty} onChange={event => setDifficulty(event.target.value as TDifficulty)}>
            {difficulties.map(value => <option key={value} value={value}>{labels[value]}</option>)}
          </select>
        </label>
        <button className="primary" disabled={!canGenerate}>
          {generate.isPending ? 'Queueing…' : 'Generate quiz'}
        </button>
      </form>
      {isGenerating && (
        <div className="mt-4 flex items-center gap-3 rounded-lg bg-ward-mint px-3 py-2
            font-bold text-ward-teal" role="status">
          <LoaderCircle aria-hidden="true" className="motion-safe:animate-spin" />
          {activeJob?.status === 'queued' ? 'Quiz queued. You can come back later.'
            : 'Generating your quiz…'}
        </div>
      )}
      {(selectedTextCount === 0 || selectedCount > 24) && (
        <p className="mt-3 text-ward-muted">
          Select up to 24 sources, including at least one with extracted text.
        </p>
      )}
      {generate.error && <p role="alert">{generate.error.message}</p>}
      {jobs.error && <p role="alert">{jobs.error.message}</p>}
      {activeJob && recoveryError && <p role="alert">{recoveryError}</p>}
      {!!jobs.data?.length && (
        <ul aria-label="Quiz history" className="mt-5 grid list-none gap-2 p-0">
          {jobs.data.map(job => (
            <li key={job.id} className="rounded-lg border border-ward-line px-3 py-2">
              <p className="m-0" aria-live="polite">
                <strong>{labels[job.difficulty].split(' · ')[0]}</strong>
                {' · '}{statuses[job.status]}
              </p>
              {job.error_message && <p className="m-0 text-ward-muted">{job.error_message}</p>}
              <div className="flex flex-wrap items-center gap-4">
                {job.status === 'failed' && (
                  <button className="primary" type="button"
                    disabled={manageQuiz.isPending || generate.isPending || Boolean(activeJob)}
                    onClick={() => handleManageQuiz(job.id, 'retry')}>
                    Retry generation
                  </button>
                )}
                {job.status === 'completed' && (
                  <>
                    <Link href={soloUrl(job.id)} className="primary">Play wards</Link>
                    <button className="min-h-11 cursor-pointer border-0 bg-transparent p-0
                        font-bold text-ward-teal underline underline-offset-4"
                      onClick={() => setOpenQuizId(job.id)} aria-pressed={openQuizId === job.id}>
                      Open quiz
                    </button>
                  </>
                )}
                <button className="min-h-11 cursor-pointer border-0 bg-transparent p-0
                    font-bold text-ward-teal underline underline-offset-4 disabled:opacity-60"
                  type="button" disabled={manageQuiz.isPending}
                  onClick={() => handleManageQuiz(job.id, isActive(job) ? 'cancel' : 'delete')}>
                  {isActive(job) ? 'Cancel generation' : 'Delete quiz'}
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {openQuizId && preview.isPending && <p role="status">Opening quiz…</p>}
      {preview.error && <p role="alert">{preview.error.message}</p>}
      {preview.data && <QuizPreview quiz={preview.data.quiz} key={openQuizId} />}
    </section>
  );
}
