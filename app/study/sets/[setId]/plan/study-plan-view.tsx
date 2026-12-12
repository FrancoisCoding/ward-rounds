import type { FormEvent } from 'react';
import { CalendarDays, Sparkles } from 'lucide-react';
import Link from 'next/link';
import { Button } from '@/app/components/ui/button';
import { Card, CardContent, CardHeader } from '@/app/components/ui/card';
import { Input } from '@/app/components/ui/input';
import { Progress } from '@/app/components/ui/progress';
import { soloUrl } from '@/lib/solo-url';
import type { IStudyPlan, IStudyProgressRow } from '@/lib/study-plan';

const formatDate = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  timeZone: 'UTC',
});

function ProgressList({ title, rows }: { title: string; rows: IStudyProgressRow[] }) {
  return (
    <Card>
      <CardHeader>
        <h2 className="m-0 text-xl">{title}</h2>
      </CardHeader>
      <CardContent>
        {rows.length === 0 ? (
          <p className="m-0">Complete a scored ward to see your progress.</p>
        ) : (
          <ul className="m-0 grid list-none gap-4 p-0">
            {rows.map((row) => (
              <li key={row.label}>
                <div className="flex flex-wrap justify-between gap-2">
                  <strong>{row.label}</strong>
                  <span>
                    {Math.round((100 * row.correct) / row.practiced)}% across {row.practiced}{' '}
                    questions
                  </span>
                </div>
                {row.partiallyCorrect && (
                  <p className="mb-1 text-sm text-ward-muted">
                    {row.partiallyCorrect} question{row.partiallyCorrect === 1 ? '' : 's'} with
                    partial credit
                  </p>
                )}
                <Progress
                  aria-label={row.label + ' accuracy'}
                  max={row.practiced}
                  value={row.correct}
                />
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

/** Present study tasks, date controls, and progress without owning saved state or requests. */
export function StudyPlanView({
  setId,
  plan,
  isUpdating,
  updateError,
  onDateSubmit,
  onClearDate,
}: {
  setId: string;
  plan: IStudyPlan;
  isUpdating: boolean;
  updateError: Error | null;
  onDateSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onClearDate: () => void;
}) {
  const { examDate, title, tasks, topics, skills } = plan;
  return (
    <div className="grid gap-4">
      <p className="m-0 text-muted-foreground">{title}</p>
      <Card className="bg-ward-mint">
        <CardHeader>
          <h2 className="m-0 flex items-center gap-2 text-xl">
            <Sparkles aria-hidden="true" /> <span>Next study tasks</span>
          </h2>
        </CardHeader>
        <CardContent>
          <ol className="m-0 grid list-none gap-3 p-0">
            {tasks.map((task) => (
              <li key={task.title} className="rounded-lg bg-card p-3">
                {task.date && (
                  <time dateTime={task.date} className="text-sm text-muted-foreground">
                    {formatDate.format(new Date(task.date))}
                  </time>
                )}
                <h3 className="mb-1 text-base">{task.title}</h3>
                <p className="text-sm">{task.description}</p>
                <Button asChild variant="outline" className="min-h-11">
                  <Link
                    href={
                      task.activityId
                        ? '/study/activities/' + task.activityId
                        : task.quizId
                          ? soloUrl(task.quizId)
                          : '/study?setId=' + setId
                    }
                    aria-label={task.quizId ? 'Open practice for ' + task.title : undefined}
                  >
                    {task.activityId
                      ? 'Open study activity'
                      : task.quizId
                        ? 'Open practice'
                        : 'Open study library'}
                  </Link>
                </Button>
              </li>
            ))}
          </ol>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <h2 className="m-0 flex items-center gap-2 text-xl">
            <CalendarDays aria-hidden="true" /> <span>Exam date</span>
          </h2>
        </CardHeader>
        <CardContent>
          <form key={examDate ?? 'unset'} className="grid gap-2" onSubmit={onDateSubmit}>
            <label className="grid gap-1 text-sm font-semibold">
              <span>Exam date (optional)</span>
              <Input className="h-11" type="date" name="examDate" defaultValue={examDate ?? ''} />
            </label>
            {updateError && <p role="alert">{updateError.message}</p>}
            <div className="flex flex-wrap gap-2">
              <Button className="min-h-11" disabled={isUpdating}>
                Save date
              </Button>
              {examDate && (
                <Button
                  variant="outline"
                  type="button"
                  className="min-h-11"
                  disabled={isUpdating}
                  onClick={onClearDate}
                >
                  Clear date
                </Button>
              )}
            </div>
          </form>
        </CardContent>
      </Card>
      <ProgressList title="By topic" rows={topics} />
      <ProgressList title="By skill" rows={skills} />
    </div>
  );
}
