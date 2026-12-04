'use client';

import { useQuery } from '@tanstack/react-query';
import { ArrowRight, BookOpen, CirclePlay, FileText } from 'lucide-react';
import Link from 'next/link';
import { StudyNumber } from '@/app/components/study-number';
import { Button } from '@/app/components/ui/button';
import { Skeleton } from '@/app/components/ui/skeleton';
import { studyOverviewSchema } from '@/lib/study-overview';
import { studyPlanSchema } from '@/lib/study-plan';
import { studyUrl } from '@/lib/study-navigation';
import { soloUrl } from '@/lib/solo-url';
import { ownerQuizUrl } from '@/lib/quiz-detail';
import { send } from './requests';
import { ErrorMessage } from './study-ui';

const workKinds = { quiz: 'Quiz', vocabulary: 'Vocabulary deck', source: 'Source' };
const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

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
  const data = overview.data;
  const dueIds = new Set(data?.dueDecks.map((deck) => deck.id));
  const tasks =
    plan.data?.tasks.filter((task) => !task.activityId || !dueIds.has(task.activityId)) ?? [];
  const primary = data?.resume
    ? {
        title: 'Continue your saved ward',
        description: data.resume.title,
        href: soloUrl(data.resume.quizId, data.resume.id),
        action: 'Resume ward',
        Icon: CirclePlay,
      }
    : data?.dueDecks[0]
      ? {
          title: 'Your next review is ready',
          description: data.dueDecks[0].title,
          href: '/study/activities/' + data.dueDecks[0].id,
          action: 'Review due vocabulary',
          Icon: BookOpen,
        }
      : data?.readyQuiz
        ? {
            title: 'Put your knowledge into practice',
            description: data.readyQuiz.title,
            href: soloUrl(data.readyQuiz.id),
            action: 'Practice a saved quiz',
            Icon: CirclePlay,
          }
        : data
          ? {
              title: data.hasMaterials
                ? 'Build your next practice round'
                : 'Start with your course material',
              description: data.hasMaterials
                ? 'Use your selected sources to create a quiz.'
                : 'Add your notes, readings, or lecture slides.',
              href: studyUrl(data.hasMaterials ? 'quizzes' : 'materials', setId),
              action: data.hasMaterials ? 'Build a quiz' : 'Add study material',
              Icon: FileText,
            }
          : null;
  return (
    <div className="grid min-w-0 gap-8">
      {overview.isPending && (
        <div role="status" aria-label="Loading saved study work">
          <Skeleton className="h-40 w-full" />
        </div>
      )}
      <ErrorMessage error={overview.error} />
      {overview.isError && (
        <Button variant="outline" className="justify-self-start" onClick={() => overview.refetch()}>
          Retry saved work
        </Button>
      )}
      {primary && (
        <section aria-labelledby="continue-heading" className="study-continue">
          <primary.Icon aria-hidden="true" className="size-6 shrink-0 text-primary" />
          <div className="min-w-0 flex-1">
            <h2 id="continue-heading" className="mb-2 mt-0 text-2xl">
              {primary.title}
            </h2>
            <p className="m-0 break-words text-sm text-muted-foreground">{primary.description}</p>
            {data?.resume && (
              <p className="mb-0 mt-2 text-sm text-muted-foreground">
                {data.resume.answeredQuestions} of {data.resume.questionCount} responses saved ·
                Revision {data.resume.revision + 1}
              </p>
            )}
          </div>
          <Button asChild className="min-h-11">
            <Link href={primary.href}>
              {primary.action}
              <ArrowRight aria-hidden="true" />
            </Link>
          </Button>
        </section>
      )}
      {!!data?.dueDecks.length && (
        <section aria-labelledby="due-heading">
          <h2 id="due-heading" className="mb-1 mt-0 text-xl">
            Due vocabulary
          </h2>
          <p className="m-0 text-xs text-muted-foreground">
            Self-rated recall stays separate from quiz grades.
          </p>
          <ul className="study-task-list">
            {data.dueDecks.map((deck) => (
              <li key={deck.id}>
                <Link href={'/study/activities/' + deck.id}>
                  <span>
                    <strong>{deck.title}</strong>
                    <span>
                      <StudyNumber value={deck.due} /> due cards
                    </span>
                  </span>
                  <ArrowRight aria-hidden="true" className="size-5 shrink-0" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      <section aria-labelledby="next-study-heading" className="study-next">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="next-study-heading">Your next steps</h2>
          <Button asChild variant="ghost">
            <Link href={studyUrl('progress', setId)}>
              Open study plan <ArrowRight aria-hidden="true" />
            </Link>
          </Button>
        </div>
        {plan.isPending && (
          <Skeleton className="h-24 w-full" aria-label="Loading study recommendations" />
        )}
        <ErrorMessage error={plan.error} />
        {plan.isError && (
          <Button variant="outline" onClick={() => plan.refetch()}>
            Try again
          </Button>
        )}
        {plan.data && !tasks.length && (
          <p className="text-sm text-muted-foreground">
            {data?.dueDecks.length
              ? 'Your due vocabulary is listed above. No additional recommendations yet.'
              : 'Complete a practice ward to build your next study recommendations.'}
          </p>
        )}
        <ul className="study-task-list">
          {tasks.map((task) => (
            <li key={[task.title, task.quizId, task.activityId, task.date].join(':')}>
              <Link
                href={
                  task.activityId
                    ? '/study/activities/' + task.activityId
                    : task.quizId
                      ? soloUrl(task.quizId)
                      : studyUrl('materials', setId)
                }
              >
                <span>
                  <strong>{task.title}</strong>
                  <span>{task.description}</span>
                </span>
                <ArrowRight aria-hidden="true" className="size-5 shrink-0" />
              </Link>
            </li>
          ))}
        </ul>
      </section>
      {data && (
        <section aria-labelledby="recent-work-heading">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="recent-work-heading" className="m-0 text-xl">
              Recent saved work
            </h2>
            <Button asChild variant="ghost">
              <Link href={studyUrl('quizzes', setId)}>
                All quizzes <ArrowRight aria-hidden="true" />
              </Link>
            </Button>
          </div>
          {!data.recent.length && (
            <p className="text-sm text-muted-foreground">
              Your saved sources, quizzes, and vocabulary decks will appear here.
            </p>
          )}
          <ul className="study-task-list">
            {data.recent.map((item) => (
              <li key={item.kind + ':' + item.id}>
                <Link
                  href={
                    item.kind === 'quiz'
                      ? ownerQuizUrl(setId, item.id)
                      : '/study/' + (item.kind === 'source' ? 'sources/' : 'activities/') + item.id
                  }
                >
                  <span>
                    <strong className="break-words">{item.title}</strong>
                    <span>
                      {workKinds[item.kind]} · Created {dateFormat.format(new Date(item.createdAt))}
                    </span>
                  </span>
                  <ArrowRight aria-hidden="true" className="size-5 shrink-0" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
