'use client';

import { z } from 'zod';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { CirclePlay, History, LoaderCircle, Trophy, Zap } from 'lucide-react';
import Link from 'next/link';
import { toast } from 'sonner';
import {
  difficulties, generatedQuizSchema, quizJobSchema, type IQuizJob, type TDifficulty,
} from '@/lib/quiz-contract';
import { Badge } from '@/app/components/ui/badge';
import { Button } from '@/app/components/ui/button';
import { Card, CardContent, CardHeader } from '@/app/components/ui/card';
import { NativeSelect, NativeSelectOption } from '@/app/components/ui/native-select';
import { Skeleton } from '@/app/components/ui/skeleton';
import { soloUrl } from '@/lib/solo-url';
import { idResponse, json, send } from './requests';
import { QuizPreview } from './quiz-preview';

const previewSchema = z.object({ quiz: generatedQuizSchema });

const labels = {
  easy: 'Easy · Recognize clear cues',
  medium: 'Medium · Prioritize and compare',
  hard: 'Hard · Combine cues and make decisions',
};
const statuses = {
  queued: 'Queued',
  processing: 'Reading sources and writing questions',
  completed: 'Ready',
  failed: 'Generation failed',
  cancelled: 'Cancelled',
};
const statusColors = {
  queued: 'bg-[#faefd7] text-[#654717]',
  processing: 'bg-ward-lavender text-[#533f74]',
  completed: 'bg-ward-mint text-primary',
  failed: 'bg-[#f9e7e3] text-destructive',
  cancelled: 'bg-background text-muted-foreground',
};
const dateLabel = new Intl.DateTimeFormat('en-US', {
  month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC',
});

function isActive(job: IQuizJob) {
  return job.status === 'queued' || job.status === 'processing';
}

export default function QuizPanel({ setId, selectedCount, selectedTextCount, sourceTitles }: {
  setId: string;
  selectedCount: number;
  selectedTextCount: number;
  sourceTitles: ReadonlyMap<string, string>;
}) {
  const [difficulty, setDifficulty] = useState<TDifficulty>('easy');
  const [openQuizId, setOpenQuizId] = useState<string | null>(null);
  const requestId = useRef<string | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const deleteDialog = useRef<HTMLDialogElement>(null);
  const cancelDelete = useRef<HTMLButtonElement>(null);
  const deleteTarget = useRef<string | null>(null);
  const lastRecovery = useRef<{ id: string; at: number } | null>(null);
  const [recoveryFailure, setRecoveryFailure] = useState<{ id: string; message: string } | null>(
    null,
  );
  const client = useQueryClient();
  const endpoint = `/api/study-sets/${setId}/quizzes`;
  const jobKey = ['quiz-jobs', setId];
  const jobs = useQuery({
    queryKey: jobKey,
    queryFn: () => send(endpoint, quizJobSchema.array()),
    refetchInterval: query => query.state.data?.some(isActive) ? 3500 : false,
  });
  const preview = useQuery({
    queryKey: ['quiz-preview', setId, openQuizId],
    queryFn: () => send(`${endpoint}?quiz=${openQuizId}`, previewSchema),
    enabled: Boolean(openQuizId),
  });
  const generate = useMutation({
    mutationFn: (requestId: string) => send(
      endpoint, idResponse, json('POST', { difficulty, requestId }),
    ),
    onSuccess: () => {
      requestId.current = null;
      return client.invalidateQueries({ queryKey: jobKey });
    },
  });
  const manageQuiz = useMutation({
    mutationFn: ({ id, action }: { id: string; action: 'cancel' | 'delete' | 'retry' }) =>
      send(endpoint, idResponse, json('PATCH', { id, action })),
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
    if (action === 'delete') {
      deleteTarget.current = id;
      deleteDialog.current?.showModal();
      cancelDelete.current?.focus();
      return;
    }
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
    void send(endpoint, idResponse, json('PATCH', { id, action: 'resume' })).then(
      () => setRecoveryFailure(null),
      (error: Error) => setRecoveryFailure({ id, message: error.message }),
    );
  }, [activeJob, endpoint, jobs.dataUpdatedAt]);

  return (
    <div className="grid min-w-0 gap-4">
      <dialog ref={deleteDialog} onClose={() => { deleteTarget.current = null; }}
        aria-labelledby="delete-quiz-title" aria-describedby="delete-quiz-description"
        className="m-auto w-[calc(100%_-_2rem)] max-w-sm rounded-xl border border-border
          bg-card p-5 text-foreground shadow-xl backdrop:bg-ward-forest/55">
        <h2 className="mb-2 text-xl" id="delete-quiz-title">Delete quiz?</h2>
        <p className="mb-4 text-sm text-muted-foreground" id="delete-quiz-description">
          This permanently deletes the quiz, its saved attempts, and its scores.
        </p>
        <div className="flex flex-wrap justify-end gap-2">
          <Button ref={cancelDelete} type="button" variant="outline" className="min-h-11"
            onClick={() => deleteDialog.current?.close()}>Keep quiz</Button>
          <Button type="button" variant="destructive" className="min-h-11" onClick={() => {
            const id = deleteTarget.current;
            deleteDialog.current?.close();
            if (id) manageQuiz.mutate({ id, action: 'delete' });
          }}>Delete quiz</Button>
        </div>
      </dialog>
      <Card role="region" aria-labelledby="generation-heading" className="gap-4">
        <CardHeader className="flex items-center gap-3 px-4 sm:px-6">
          <span className="grid size-10 shrink-0 place-items-center rounded-lg
              bg-ward-lavender text-[#533f74]">
            <Zap aria-hidden="true" />
          </span>
          <div>
            <h2 className="m-0 scroll-mt-4 text-xl"
              id="generation-heading" ref={heading} tabIndex={-1}>Build a practice quiz</h2>
            <p className="m-0 text-sm text-muted-foreground">From your selected materials.</p>
          </div>
        </CardHeader>
        <CardContent className="grid gap-3 px-4 sm:px-6">
      <form className="grid gap-3" onSubmit={event => {
        event.preventDefault();
        if (canGenerate) {
          requestId.current ??= crypto.randomUUID();
          generate.mutate(requestId.current);
        }
      }}>
        <div className="grid min-w-0 gap-1.5 text-sm font-bold">
          <label htmlFor="quiz-difficulty">Difficulty</label>
          <NativeSelect id="quiz-difficulty" className="min-h-11"
            value={difficulty} onChange={event => setDifficulty(event.target.value as TDifficulty)}>
            {difficulties.map(value => (
              <NativeSelectOption key={value} value={value}>{labels[value]}</NativeSelectOption>
            ))}
          </NativeSelect>
        </div>
        <Button className="min-h-11 w-full font-bold" disabled={!canGenerate}>
          <Zap aria-hidden="true" />
          {generate.isPending ? 'Queueing…' : 'Generate quiz'}
        </Button>
      </form>
      {isGenerating && (
        <div className="flex items-center gap-3 rounded-lg bg-ward-mint px-3 py-2
            text-sm font-semibold text-primary" role="status">
          <LoaderCircle aria-hidden="true" className="motion-safe:animate-spin" />
          {activeJob?.status === 'queued' ? 'Quiz queued. You can come back later.'
            : 'Generating your quiz…'}
        </div>
      )}
      {(selectedTextCount === 0 || selectedCount > 24) && (
        <p className="m-0 text-sm text-muted-foreground">
          Select up to 24 sources, including at least one with extracted text.
        </p>
      )}
      {generate.error && <p role="alert" className="text-sm text-destructive">{generate.error.message}</p>}
      {activeJob && recoveryError && <p role="alert" className="text-sm text-destructive">{recoveryError}</p>}
        </CardContent>
      </Card>
      <Card aria-labelledby="quiz-history-heading" role="region" className="gap-4">
        <CardHeader className="flex items-center gap-3 px-4 sm:px-6">
          <span className="grid size-10 shrink-0 place-items-center rounded-lg
              bg-[#f9ebd5] text-[#714917]"><History aria-hidden="true" /></span>
          <h2 className="m-0 text-xl" id="quiz-history-heading">Quiz history</h2>
        </CardHeader>
        <CardContent className="grid gap-3 px-4 sm:px-6">
      {jobs.isPending && <Skeleton className="h-16 motion-reduce:animate-none" />}
      {jobs.error && <p role="alert" className="text-sm text-destructive">{jobs.error.message}</p>}
      {jobs.data?.length === 0 && (
        <div className="flex items-center gap-3 rounded-lg border border-dashed border-border
            bg-background px-3 py-4">
          <Trophy aria-hidden="true" className="text-primary" />
          <p className="m-0 text-sm text-muted-foreground">Your quizzes will appear here.</p>
        </div>
      )}
      {!!jobs.data?.length && (
        <ul aria-label="Quiz history" className="m-0 grid list-none gap-2 p-0">
          {jobs.data.map(job => (
            <li key={job.id} className="rounded-lg border border-border px-3 py-2">
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <Badge aria-live="polite"
                  className={`max-w-full whitespace-normal ${statusColors[job.status]}`}>
                  <span>{labels[job.difficulty].split(' · ')[0]} · {statuses[job.status]}</span>
                </Badge>
                <time dateTime={job.created_at} className="text-xs text-muted-foreground">
                  {dateLabel.format(new Date(job.created_at))}
                </time>
              </div>
              {job.error_message && <p className="mt-2 mb-0 text-sm text-muted-foreground">
                {job.error_message}
              </p>}
              <div className="mt-1 flex flex-wrap items-center gap-1">
                {job.status === 'failed' && (
                  <Button variant="secondary" className="min-h-11" type="button"
                    disabled={manageQuiz.isPending || generate.isPending || Boolean(activeJob)}
                    onClick={() => handleManageQuiz(job.id, 'retry')}>
                    Retry generation
                  </Button>
                )}
                {job.status === 'completed' && (
                  <>
                    <Button asChild size="sm" className="min-h-11">
                      <Link href={soloUrl(job.id)}><CirclePlay aria-hidden="true" /> Play wards</Link>
                    </Button>
                    <Button variant="ghost" size="sm" className="min-h-11"
                      onClick={() => setOpenQuizId(job.id)} aria-pressed={openQuizId === job.id}>
                      Open quiz
                    </Button>
                  </>
                )}
                <Button variant="ghost" size="sm" className="min-h-11 text-muted-foreground"
                  type="button" disabled={manageQuiz.isPending}
                  onClick={() => handleManageQuiz(job.id, isActive(job) ? 'cancel' : 'delete')}>
                  {isActive(job) ? 'Cancel generation' : 'Delete quiz'}
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {openQuizId && preview.isPending && <p role="status">Opening quiz…</p>}
      {preview.error && <p role="alert">{preview.error.message}</p>}
      {preview.data && openQuizId && <QuizPreview quiz={preview.data.quiz} quizId={openQuizId}
        key={openQuizId} sourceTitles={sourceTitles} />}
        </CardContent>
      </Card>
    </div>
  );
}
