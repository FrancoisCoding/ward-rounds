'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { LoaderCircle } from 'lucide-react';
import { toast } from 'sonner';
import { quizJobSchema, type IQuizJob, type TDifficulty } from '@/lib/quiz-contract';
import { Button } from '@/app/components/ui/button';
import { CapturedQuizLoading } from '@/app/components/loading/captured-quiz';
import { QuizBuilder } from './quiz-builder';
import { QuizHistoryView } from './quiz-history';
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
import { SelectedMaterials } from './selected-materials';
import { useStudyMaterials } from './use-study-materials';
import type { TQuizTaskAction } from './quiz-task';
import { idResponse, json, send } from './requests';

function isActive(job: IQuizJob) {
  return job.status === 'queued' || job.status === 'processing';
}

export default function QuizPanel({ setId }: { setId: string }) {
  const materials = useStudyMaterials(setId);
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
    mutationKey: ['study-generation', setId],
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
    materials.canGenerate && !generate.isPending && !activeJob && !manageQuiz.isPending;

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
      <QuizBuilder
        materials={
          <SelectedMaterials setId={setId} materials={materials} isDisabled={generate.isPending} />
        }
        difficulty={difficulty}
        isPending={generate.isPending}
        canGenerate={canGenerate}
        headingRef={heading}
        onDifficultyChange={setDifficulty}
        onGenerate={() => {
          requestId.current ??= crypto.randomUUID();
          generate.mutate(requestId.current);
        }}
        feedback={
          <>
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
          </>
        }
      />
      <QuizHistoryView
        jobs={jobs.data}
        setId={setId}
        isManaging={manageQuiz.isPending}
        isRetryDisabled={manageQuiz.isPending || generate.isPending || Boolean(activeJob)}
        onManage={handleManageQuiz}
        onDelete={handleDeleteQuiz}
        feedback={
          <>
            {jobs.isPending && (
              <CapturedQuizLoading part="history" label="Loading quiz history" isCompact />
            )}
            {jobs.error && (
              <div role="alert">
                <p className="text-sm text-destructive">{jobs.error.message}</p>
                <Button variant="outline" onClick={() => jobs.refetch()}>
                  Reload quiz history
                </Button>
              </div>
            )}
          </>
        }
      />
    </div>
  );
}
