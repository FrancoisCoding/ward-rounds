import type { ReactNode } from 'react';
import { Trophy } from 'lucide-react';
import { QuizTask, type TQuizTaskAction } from './quiz-task';
import type { IQuizJob } from '@/lib/quiz-contract';

interface IQuizHistoryRowsProps {
  jobs: IQuizJob[];
  setId: string;
  isManaging: boolean;
  isRetryDisabled: boolean;
  onManage: (id: string, action: TQuizTaskAction) => void;
  onDelete: (id: string, trigger: HTMLButtonElement | null) => void;
}

/** Share the saved quiz rows with geometry capture without mounting job recovery. */
export function QuizHistoryRows({
  jobs,
  setId,
  isManaging,
  isRetryDisabled,
  onManage,
  onDelete,
}: IQuizHistoryRowsProps) {
  return (
    <ul aria-label="Quiz history" className="m-0 grid list-none gap-2 p-0">
      {jobs.map((job) => (
        <QuizTask
          key={job.id}
          job={job}
          setId={setId}
          isManaging={isManaging}
          isRetryDisabled={isRetryDisabled}
          onManage={onManage}
          onDelete={onDelete}
        />
      ))}
    </ul>
  );
}

/** Show saved quiz history while its owner supplies loading, errors, and job actions. */
export function QuizHistoryView({
  jobs,
  feedback,
  ...rowProps
}: Omit<IQuizHistoryRowsProps, 'jobs'> & { jobs?: IQuizJob[]; feedback?: ReactNode }) {
  return (
    <section aria-labelledby="quiz-history-heading" className="grid gap-4">
      <h2 className="m-0 text-xl" id="quiz-history-heading">
        Quiz history
      </h2>
      <div className="grid gap-3">
        {feedback}
        {jobs?.length === 0 && (
          <div
            className="flex items-center gap-3 rounded-lg border border-dashed border-border
            bg-background px-3 py-4"
          >
            <Trophy aria-hidden="true" className="text-primary" />
            <p className="m-0 text-sm text-muted-foreground">Your quizzes will appear here.</p>
          </div>
        )}
        {!!jobs?.length && <QuizHistoryRows jobs={jobs} {...rowProps} />}
      </div>
    </section>
  );
}
