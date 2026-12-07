'use client';

import { useQuery } from '@tanstack/react-query';
import { LoaderCircle } from 'lucide-react';
import { Button } from '@/app/components/ui/button';
import { CapturedOverviewLoading } from '@/app/components/loading/captured-overview';
import { studyOverviewSchema } from '@/lib/study-overview';
import { studyPlanSchema } from '@/lib/study-plan';
import { send } from './requests';
import { ErrorMessage } from './study-ui';
import { StudyOverviewView } from './overview-view';

interface IStudyOverviewProps {
  setId: string;
}

/** Prioritize real unfinished wards and due reviews without creating or completing study work. */
export function StudyOverview({ setId }: IStudyOverviewProps) {
  const now = new Date();
  const today = new Date(now.getTime() - now.getTimezoneOffset() * 60_000)
    .toISOString()
    .slice(0, 10);
  const overview = useQuery({
    queryKey: ['study-overview', setId],
    queryFn: () => send(`/api/study-sets/${setId}/overview`, studyOverviewSchema),
  });
  const plan = useQuery({
    queryKey: ['study-plan', setId, today],
    queryFn: () => send(`/api/study-sets/${setId}/plan?today=${today}`, studyPlanSchema),
  });
  if (overview.isPending || plan.isPending) {
    return <CapturedOverviewLoading label="Loading saved study work" />;
  }
  return (
    <div className="relative">
      {(overview.isFetching || plan.isFetching) && (
        <span
          role="status"
          aria-label="Refreshing saved study work"
          className="absolute right-2 top-2 text-muted-foreground"
        >
          <LoaderCircle aria-hidden="true" className="size-4 motion-safe:animate-spin" />
        </span>
      )}
      <StudyOverviewView
        setId={setId}
        data={overview.data}
        plan={plan.data}
        overviewFeedback={
          <>
            <ErrorMessage error={overview.error} />
            {overview.isError && (
              <Button
                variant="outline"
                className="justify-self-start"
                onClick={() => overview.refetch()}
              >
                Retry saved work
              </Button>
            )}
          </>
        }
        planFeedback={
          <>
            <ErrorMessage error={plan.error} />
            {plan.isError && (
              <Button variant="outline" onClick={() => plan.refetch()}>
                Try again
              </Button>
            )}
          </>
        }
      />
    </div>
  );
}
