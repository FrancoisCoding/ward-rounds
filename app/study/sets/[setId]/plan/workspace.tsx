'use client';

import { ContentLoading } from '@/app/components/content-loading';

import { QueryClient, QueryClientProvider, useMutation, useQuery, useQueryClient }
  from '@tanstack/react-query';
import { CalendarDays, Sparkles } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/app/components/ui/button';
import { Card, CardContent, CardHeader } from '@/app/components/ui/card';
import { Input } from '@/app/components/ui/input';
import { Progress } from '@/app/components/ui/progress';
import { ProgressHistory } from '@/app/study/progress-history';
import { json, send } from '@/app/study/requests';
import { soloUrl } from '@/lib/solo-url';
import { examDateSchema, studyPlanSchema, type IStudyProgressRow } from '@/lib/study-plan';

const formatDate = new Intl.DateTimeFormat('en-US', {
  month: 'short', day: 'numeric', timeZone: 'UTC',
});

function ProgressList({ title, rows }: { title: string; rows: IStudyProgressRow[] }) {
  return (
    <Card>
      <CardHeader><h2 className="m-0 text-xl">{title}</h2></CardHeader>
      <CardContent>
        {rows.length === 0 ? <p className="m-0">Complete a scored ward to see your progress.</p>
          : <ul className="m-0 grid list-none gap-4 p-0">
            {rows.map(row => <li key={row.label}>
              <div className="flex flex-wrap justify-between gap-2">
                <strong>{row.label}</strong>
                <span>{Math.round(100 * row.correct / row.practiced)}% across {row.practiced} questions</span>
              </div>
              {row.partiallyCorrect && <p className="mb-1 text-sm text-ward-muted">
                {row.partiallyCorrect} question{row.partiallyCorrect === 1 ? '' : 's'} with partial credit
              </p>}
              <Progress aria-label={row.label + ' accuracy'} max={row.practiced}
                value={row.correct} />
            </li>)}
          </ul>}
      </CardContent>
    </Card>
  );
}

function PlanContent({ setId }: { setId: string }) {
  const [today] = useState(() => {
    const now = new Date();
    return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
  });
  const client = useQueryClient();
  const endpoint = '/api/study-sets/' + setId + '/plan';
  const key = ['study-plan', setId, today];
  const plan = useQuery({ queryKey: key,
    queryFn: () => send(endpoint + '?today=' + today, studyPlanSchema) });
  const update = useMutation({
    mutationFn: (examDate: string | null) => send(endpoint, examDateSchema, json('PATCH', { examDate })),
    onSuccess: () => {
      toast.success('Study plan updated.');
      return client.invalidateQueries({ queryKey: key });
    },
  });
  if (plan.isPending) return <ContentLoading label="Loading your study plan" />;
  if (plan.isError) return <div className="min-h-[65svh]">
    <p role="alert">{plan.error.message}</p>
    <Button variant="outline" onClick={() => plan.refetch()}>Reload study plan</Button>
  </div>;
  const { examDate, title, tasks, topics, skills } = plan.data;

  return (
    <div className="grid gap-4">
      <p className="m-0 text-muted-foreground">{title}</p>
      <Card className="bg-ward-mint">
        <CardHeader>
          <h2 className="m-0 flex items-center gap-2 text-xl">
            <Sparkles aria-hidden="true" /> Next study tasks
          </h2>
        </CardHeader>
        <CardContent>
          <ol className="m-0 grid list-none gap-3 p-0">
            {tasks.map(task => <li key={task.title} className="rounded-lg bg-card p-3">
              {task.date && <time dateTime={task.date} className="text-sm text-muted-foreground">
                {formatDate.format(new Date(task.date))}
              </time>}
              <h3 className="mb-1 text-base">{task.title}</h3>
              <p className="text-sm">{task.description}</p>
              <Button asChild variant="outline" className="min-h-11">
                <Link href={task.activityId ? '/study/activities/' + task.activityId
                  : task.quizId ? soloUrl(task.quizId) : '/study?setId=' + setId}
                  aria-label={task.quizId ? 'Open practice for ' + task.title : undefined}>
                  {task.activityId ? 'Open study activity' : task.quizId ? 'Open practice' : 'Open study library'}
                </Link>
              </Button>
            </li>)}
          </ol>
        </CardContent>
      </Card>
      <Card>
        <CardHeader><h2 className="m-0 flex items-center gap-2 text-xl">
          <CalendarDays aria-hidden="true" /> Exam date
        </h2></CardHeader>
        <CardContent>
          <form key={examDate ?? 'unset'} className="grid gap-2" onSubmit={event => {
            event.preventDefault();
            const value = String(new FormData(event.currentTarget).get('examDate'));
            update.mutate(value || null);
          }}>
            <label className="grid gap-1 text-sm font-semibold">
              Exam date (optional)
              <Input className="h-11" type="date" name="examDate" defaultValue={examDate ?? ''} />
            </label>
            {update.error && <p role="alert">{update.error.message}</p>}
            <div className="flex flex-wrap gap-2">
              <Button className="min-h-11" disabled={update.isPending}>Save date</Button>
              {examDate && <Button variant="outline" type="button" className="min-h-11"
                disabled={update.isPending} onClick={() => update.mutate(null)}>Clear date</Button>}
            </div>
          </form>
        </CardContent>
      </Card>
      <ProgressList title="By topic" rows={topics} />
      <ProgressList title="By skill" rows={skills} />
    </div>
  );
}

export function StudyPlan({ setId }: { setId: string }) {
  const [client] = useState(() => new QueryClient({
    defaultOptions: { queries: { retry: false } },
  }));
  return <QueryClientProvider client={client}><ProgressHistory setId={setId} /><PlanContent setId={setId} /></QueryClientProvider>;
}
