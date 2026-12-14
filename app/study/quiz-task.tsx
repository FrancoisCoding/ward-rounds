'use client';

import {
  Check,
  Copy,
  CirclePlay,
  LoaderCircle,
  MoreHorizontal,
  RotateCcw,
  Square,
  Trash2,
} from 'lucide-react';
import Link from 'next/link';
import { useRef, useState } from 'react';
import { Dialog } from '@base-ui/react/dialog';
import { toast } from 'sonner';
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
  const [isManualCopyOpen, setIsManualCopyOpen] = useState(false);
  const supportDetails = JSON.stringify(
    {
      jobId: job.id,
      status: job.status,
      difficulty: job.difficulty,
      updatedAt: job.updated_at,
      error: 'Quiz generation could not be completed.',
    },
    null,
    2,
  );
  const handleCopySupportDetails = async () => {
    try {
      await navigator.clipboard.writeText(supportDetails);
      toast.success('Support details copied.');
    } catch {
      setIsManualCopyOpen(true);
      toast.error('Clipboard unavailable. Select and copy the details instead.');
    }
  };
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
          <Button asChild variant="link" className="min-h-11 px-2">
            <Link href={ownerQuizUrl(setId, job.id)}>Open quiz</Link>
          </Button>
        )}
        {job.status === 'completed' && (
          <Button asChild variant="outline" className="min-h-11 border-primary bg-raised">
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
            {job.status === 'failed' && (
              <DropdownMenuItem onClick={handleCopySupportDetails}>
                <Copy aria-hidden="true" />
                Copy support details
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
      {isActive && (
        <div className="quiz-task-secondary">
          <p className="m-0 text-sm text-muted-foreground">
            Your quiz will be saved here. You can return later.
          </p>
        </div>
      )}
      <Dialog.Root open={isManualCopyOpen} onOpenChange={setIsManualCopyOpen}>
        <Dialog.Portal>
          <Dialog.Backdrop className="fixed inset-0 z-50 bg-foreground/40" />
          <Dialog.Popup
            className="fixed left-1/2 top-1/2 z-50 grid w-[calc(100%-2rem)]
            max-w-lg -translate-x-1/2 -translate-y-1/2 gap-4 rounded-xl border
            border-border bg-card p-6 shadow-lg"
          >
            <Dialog.Title className="m-0 text-xl">Copy support details</Dialog.Title>
            <Dialog.Description className="m-0 text-sm text-muted-foreground">
              Select the details below and copy them into your support message.
            </Dialog.Description>
            <textarea
              aria-label="Support details"
              readOnly
              rows={9}
              value={supportDetails}
              onFocus={(event) => event.currentTarget.select()}
              className="w-full rounded-md border border-input bg-card p-3 text-sm"
            />
            <Dialog.Close render={<Button variant="outline" />}>Done</Dialog.Close>
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>
    </li>
  );
}
