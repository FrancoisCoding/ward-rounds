'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { LoaderCircle, Trophy, Zap } from 'lucide-react';
import { toast } from 'sonner';
import { difficulties, quizJobSchema, type IQuizJob, type TDifficulty } from '@/lib/quiz-contract';
import { Button } from '@/app/components/ui/button';
import { Card, CardContent, CardHeader } from '@/app/components/ui/card';
import { NativeSelect, NativeSelectOption } from '@/app/components/ui/native-select';
import { Skeleton } from '@/app/components/ui/skeleton';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/app/components/ui/alert-dialog';
import { QuizTask, type TQuizTaskAction } from './quiz-task';
import { idResponse, json, send } from './requests';

const labels = {
  easy: 'Easy · Recognize clear cues',
  medium: 'Medium · Prioritize and compare',
  hard: 'Hard · Combine cues and make decisions',
};

function isActive(job: IQuizJob) {
  return job.status === 'queued' || job.status === 'processing';
}

export default function QuizPanel({
  setId,
  selectedCount,
  selectedTextCount,
}: {
  setId: string;
  selectedCount: number;
  selectedTextCount: number;
}) {
  const [difficulty, setDifficulty] = useState<TDifficulty>('easy');
  const requestId = useRef<string | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);
  const deleteTrigger = useRef<HTMLButtonElement | null>(null);
  const cancelDelete = useRef<HTMLButtonElement>(null);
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
    refetchInterval: (query) => (query.state.data?.some(isActive) ? 3500 : false),
  });
  const generate = useMutation({
    mutationFn: (requestId: string) =>
      send(endpoint, idResponse, json('POST', { difficulty, requestId })),
    onSuccess: () => {
      requestId.current = null;
      return client.invalidateQueries({ queryKey: jobKey });
    },
  });
  const manageQuiz = useMutation({
    mutationFn: ({ id, action }: { id: string; action: 'cancel' | 'delete' | 'retry' }) =>
      send(endpoint, idResponse, json('PATCH', { id, action })),
    onSuccess: (_result, { action }) => {
      const notices = {
        cancel: 'Quiz generation cancelled.',
        delete: 'Quiz deleted.',
        retry: 'Retry queued.',
      };
      toast.success(notices[action]);
    },
    onError: (error) => toast.error(error.message, { duration: 7000 }),
    onSettled: async (_result, error) => {
      await client.invalidateQueries({ queryKey: jobKey });
      if (!error) heading.current?.focus();
    },
  });
  const activeJob = jobs.data?.find(isActive);
  const recoveryError = recoveryFailure?.id === activeJob?.id ? recoveryFailure?.message : null;
  const isRetrying = manageQuiz.isPending && manageQuiz.variables?.action === 'retry';
  const isGenerating = generate.isPending || isRetrying || Boolean(activeJob && !recoveryError);
  const canGenerate =
    selectedTextCount > 0 &&
    selectedCount <= 24 &&
    !generate.isPending &&
    !activeJob &&
    !manageQuiz.isPending;

  function handleManageQuiz(id: string, action: TQuizTaskAction) {
    manageQuiz.mutate({ id, action });
  }

  function handleDeleteQuiz(id: string, trigger: HTMLButtonElement | null) {
    deleteTrigger.current = trigger;
    setDeleteTarget(id);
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
      <AlertDialog
        open={deleteTarget !== null}
        onOpenChange={(isOpen) => {
          if (!isOpen) setDeleteTarget(null);
        }}
      >
        <AlertDialogContent initialFocus={cancelDelete} finalFocus={deleteTrigger}>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete quiz?</AlertDialogTitle>
            <AlertDialogDescription>
              This permanently deletes the quiz, its saved attempts, and its scores.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel ref={cancelDelete} className="min-h-11">
              Keep quiz
            </AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              className="min-h-11"
              onClick={() => {
                const id = deleteTarget;
                setDeleteTarget(null);
                if (id) manageQuiz.mutate({ id, action: 'delete' });
              }}
            >
              Delete quiz
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <Card role="region" aria-labelledby="generation-heading" className="gap-4">
        <CardHeader className="flex items-center gap-3 px-4 sm:px-6">
          <span
            className="grid size-10 shrink-0 place-items-center rounded-lg
              bg-ward-mint text-primary"
          >
            <Zap aria-hidden="true" />
          </span>
          <div>
            <h2
              className="m-0 scroll-mt-4 text-xl"
              id="generation-heading"
              ref={heading}
              tabIndex={-1}
            >
              Build a practice quiz
            </h2>
            <p className="m-0 text-sm text-muted-foreground">From your selected materials.</p>
          </div>
        </CardHeader>
        <CardContent className="grid gap-3 px-4 sm:px-6">
          <form
            className="grid items-end gap-3 sm:grid-cols-[minmax(0,1fr)_auto]"
            onSubmit={(event) => {
              event.preventDefault();
              if (canGenerate) {
                requestId.current ??= crypto.randomUUID();
                generate.mutate(requestId.current);
              }
            }}
          >
            <div className="grid min-w-0 gap-1.5 text-sm font-bold">
              <label htmlFor="quiz-difficulty">Difficulty</label>
              <NativeSelect
                id="quiz-difficulty"
                className="min-h-11"
                value={difficulty}
                onChange={(event) => {
                  const value = difficulties.find((item) => item === event.target.value);
                  if (value) setDifficulty(value);
                }}
              >
                {difficulties.map((value) => (
                  <NativeSelectOption key={value} value={value}>
                    {labels[value]}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </div>
            <Button className="min-h-11 w-full font-bold" disabled={!canGenerate}>
              <Zap aria-hidden="true" />
              {generate.isPending ? 'Queueing…' : 'Generate quiz'}
            </Button>
          </form>
          {isGenerating && (
            <div
              className="flex items-center gap-3 rounded-lg bg-ward-mint px-3 py-2
            text-sm font-semibold text-primary"
              role="status"
            >
              <LoaderCircle aria-hidden="true" className="motion-safe:animate-spin" />
              {activeJob?.status === 'queued'
                ? 'Quiz queued. You can come back later.'
                : 'Generating your quiz…'}
            </div>
          )}
          {(selectedTextCount === 0 || selectedCount > 24) && (
            <p className="m-0 text-sm text-muted-foreground">
              Select up to 24 sources, including at least one with extracted text.
            </p>
          )}
          {generate.error && (
            <p role="alert" className="text-sm text-destructive">
              {generate.error.message}
            </p>
          )}
          {activeJob && recoveryError && (
            <p role="alert" className="text-sm text-destructive">
              {recoveryError}
            </p>
          )}
        </CardContent>
      </Card>
      <section aria-labelledby="quiz-history-heading" className="grid gap-4">
        <h2 className="m-0 text-xl" id="quiz-history-heading">
          Quiz history
        </h2>
        <div className="grid gap-3">
          {jobs.isPending && <Skeleton className="h-16 motion-reduce:animate-none" />}
          {jobs.error && (
            <div role="alert">
              <p className="text-sm text-destructive">{jobs.error.message}</p>
              <Button variant="outline" onClick={() => jobs.refetch()}>
                Reload quiz history
              </Button>
            </div>
          )}
          {jobs.data?.length === 0 && (
            <div
              className="flex items-center gap-3 rounded-lg border border-dashed border-border
            bg-background px-3 py-4"
            >
              <Trophy aria-hidden="true" className="text-primary" />
              <p className="m-0 text-sm text-muted-foreground">Your quizzes will appear here.</p>
            </div>
          )}
          {!!jobs.data?.length && (
            <ul aria-label="Quiz history" className="m-0 grid list-none gap-2 p-0">
              {jobs.data.map((job) => (
                <QuizTask
                  key={job.id}
                  job={job}
                  setId={setId}
                  isManaging={manageQuiz.isPending}
                  isRetryDisabled={manageQuiz.isPending || generate.isPending || Boolean(activeJob)}
                  onManage={handleManageQuiz}
                  onDelete={handleDeleteQuiz}
                />
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}
