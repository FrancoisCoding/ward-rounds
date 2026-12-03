'use client';

import {
  Check,
  CirclePlay,
  LoaderCircle,
  MoreHorizontal,
  RotateCcw,
  Square,
  Trash2,
} from 'lucide-react';
import Link from 'next/link';
import { useRef } from 'react';
import { Button } from '@/app/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/app/components/ui/dropdown-menu';
import type { IQuizJob } from '@/lib/quiz-contract';
import { ownerQuizUrl } from '@/lib/quiz-detail';
import { soloUrl } from '@/lib/solo-url';

export type TQuizTaskAction = 'cancel' | 'retry';
interface IQuizTaskProps {
  job: IQuizJob;
  setId: string;
  isManaging: boolean;
  isRetryDisabled: boolean;
  onManage: (id: string, action: TQuizTaskAction) => void;
  onDelete: (id: string, trigger: HTMLButtonElement | null) => void;
}
const statuses = {
  queued: 'Queued',
  processing: 'Processing',
  completed: 'Ready',
  failed: 'Generation failed',
  cancelled: 'Cancelled',
};
const descriptions = {
  queued: 'Waiting for generation to start. You can leave this page and return later.',
  processing: 'Generation is in progress. Detailed processing steps are not available.',
  completed: 'Your quiz is ready to review and play.',
  failed: 'Retry uses the same request, original sources, and difficulty.',
  cancelled: 'Generation was cancelled. Create a new quiz when you are ready.',
};
const dateLabel = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'UTC',
});

/** Present a durable generation state with details and focus-managed contextual actions. */
export function QuizTask({
  job,
  setId,
  isManaging,
  isRetryDisabled,
  onManage,
  onDelete,
}: IQuizTaskProps) {
  const trigger = useRef<HTMLButtonElement>(null);
  const isActive = job.status === 'queued' || job.status === 'processing';
  const difficulty = job.difficulty.charAt(0).toUpperCase() + job.difficulty.slice(1);
  return (
    <li className="quiz-task" data-state={job.status}>
      <div className="quiz-task-top">
        <span className="quiz-task-indicator" aria-hidden="true">
          {isActive ? (
            <LoaderCircle className="motion-safe:animate-spin" />
          ) : job.status === 'completed' ? (
            <Check />
          ) : (
            <Square />
          )}
        </span>
        <div className="min-w-0 flex-1">
          <p className="m-0 text-sm font-semibold" aria-live="polite">
            {difficulty} · {statuses[job.status]}
          </p>
          <time dateTime={job.created_at} className="text-xs text-muted-foreground">
            {dateLabel.format(new Date(job.created_at))} · UTC
          </time>
        </div>
        {job.status === 'completed' && (
          <Button asChild variant="outline" className="min-h-11">
            <Link href={soloUrl(job.id)}>
              <CirclePlay aria-hidden="true" /> Play wards
            </Link>
          </Button>
        )}
        <DropdownMenu>
          <DropdownMenuTrigger
            ref={trigger}
            render={<Button variant="ghost" size="icon" className="size-11" />}
            aria-label={'Quiz actions for ' + difficulty.toLowerCase() + ' quiz'}
            disabled={isManaging}
          >
            <MoreHorizontal aria-hidden="true" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" aria-label="Quiz actions">
            {job.status === 'failed' && (
              <DropdownMenuItem
                disabled={isRetryDisabled}
                onClick={() => onManage(job.id, 'retry')}
              >
                <RotateCcw aria-hidden="true" />
                Retry generation
              </DropdownMenuItem>
            )}
            {isActive ? (
              <DropdownMenuItem onClick={() => onManage(job.id, 'cancel')}>
                <Square aria-hidden="true" />
                Cancel generation
              </DropdownMenuItem>
            ) : (
              <DropdownMenuItem
                variant="destructive"
                onClick={() => onDelete(job.id, trigger.current)}
              >
                <Trash2 aria-hidden="true" />
                Delete quiz
              </DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      {job.error_message && (
        <p className="mb-2 mt-3 text-sm text-destructive">{job.error_message}</p>
      )}
      <div className="quiz-task-secondary">
        <details className="min-w-0">
          <summary className="inline-flex min-h-11 cursor-pointer items-center text-sm font-medium">
            Generation details
          </summary>
          <div className="quiz-task-details">
            <p className="m-0 text-sm">{descriptions[job.status]}</p>
            <dl className="m-0 grid gap-2 text-xs text-muted-foreground">
              <div>
                <dt className="font-semibold">Last updated (UTC)</dt>
                <dd className="m-0">{new Date(job.updated_at).toISOString()}</dd>
              </div>
              <div>
                <dt className="font-semibold">Request ID</dt>
                <dd className="m-0 break-all">{job.id}</dd>
              </div>
            </dl>
          </div>
        </details>
        {job.status === 'completed' && (
          <Button asChild variant="ghost" className="min-h-11">
            <Link href={ownerQuizUrl(setId, job.id)}>Open quiz</Link>
          </Button>
        )}
      </div>
    </li>
  );
}
