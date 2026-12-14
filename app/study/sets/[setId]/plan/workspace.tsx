'use client';

import { CapturedProgressLoading } from '@/app/components/loading/captured-progress';
import { StudyPlanView } from './study-plan-view';

import {
  QueryClient,
  QueryClientProvider,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/app/components/ui/button';
import { ProgressHistory } from '@/app/study/progress-history';
import { json, send } from '@/app/study/requests';
import { examDateSchema, studyPlanSchema } from '@/lib/study-plan';

function PlanContent({ setId }: { setId: string }) {
  const [today] = useState(() => {
    const now = new Date();
    return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
  });
  const client = useQueryClient();
  const endpoint = '/api/study-sets/' + setId + '/plan';
  const key = ['study-plan', setId, today];
  const plan = useQuery({
    queryKey: key,
    queryFn: () => send(endpoint + '?today=' + today, studyPlanSchema),
  });
  const update = useMutation({
    mutationFn: (examDate: string | null) =>
      send(endpoint, examDateSchema, json('PATCH', { examDate })),
    onSuccess: () => {
      toast.success('Study plan updated.');
      return client.invalidateQueries({ queryKey: key });
    },
  });
  if (plan.isPending)
    return <CapturedProgressLoading part="plan" label="Loading your study plan" />;
  if (!plan.data)
    return (
      <div className="min-h-[65svh]">
        <p role="alert">{plan.error?.message ?? 'Could not load your study plan.'}</p>
        <Button variant="outline" onClick={() => plan.refetch()}>
          Reload study plan
        </Button>
      </div>
    );
  return (
    <>
      {plan.isError && (
        <div role="alert">
          <p>{plan.error?.message ?? 'Could not load your study plan.'}</p>
          <Button variant="outline" onClick={() => plan.refetch()}>
            Reload study plan
          </Button>
        </div>
      )}
      <StudyPlanView
        setId={setId}
        plan={plan.data}
        isUpdating={update.isPending}
        updateError={update.error}
        onClearDate={() => update.mutate(null)}
        onDateSubmit={(event) => {
          event.preventDefault();
          const value = String(new FormData(event.currentTarget).get('examDate'));
          update.mutate(value || null);
        }}
      />
    </>
  );
}

export function StudyPlan({ setId }: { setId: string }) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: { queries: { retry: false } },
      }),
  );
  return (
    <QueryClientProvider client={client}>
      <ProgressHistory setId={setId} />
      <PlanContent setId={setId} />
    </QueryClientProvider>
  );
}
