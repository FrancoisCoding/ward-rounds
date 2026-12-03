'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, BookOpen, FolderOpen, Layers3 } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, type FormEvent } from 'react';
import { StudyNumber } from '@/app/components/study-number';
import { Button } from '@/app/components/ui/button';
import { Input } from '@/app/components/ui/input';
import { Skeleton } from '@/app/components/ui/skeleton';
import { setDetailsSchema, studySetSchema, type IStudySet } from '@/lib/study-contract';
import { studyUrl, type TStudyView } from '@/lib/study-navigation';
import { studyPlanSchema } from '@/lib/study-plan';
import { StudyMaterials } from './materials';
import QuizPanel from './quiz-panel';
import { json, send } from './requests';
import { SignIn } from './sign-in';
import { ErrorMessage, field, sessionKey, sessionSchema, type ISetDetails } from './study-ui';

interface IStudyWorkspaceProps {
  hasGoogleError: boolean;
  initialSetId?: string;
  initialView: TStudyView;
  isCreatingSet: boolean;
}

function LibraryLoading({ label }: { label: string }) {
  return (
    <div className="grid gap-3" role="status" aria-label={label}>
      <Skeleton className="h-12 w-full motion-reduce:animate-none" />
      <Skeleton className="h-28 w-full motion-reduce:animate-none" />
    </div>
  );
}

function StudySetOverview({ detail }: { detail: ISetDetails }) {
  const metrics = [
    { label: 'Materials', total: detail.study_sources.length },
    {
      label: 'Selected',
      total: detail.study_sources.filter((source) => source.is_selected).length,
    },
    {
      label: 'Readable sections',
      total: detail.study_sources.reduce(
        (sum, source) =>
          sum + source.study_source_sections.filter((section) => section.has_text).length,
        0,
      ),
    },
  ];
  return (
    <ul aria-label="Study set overview" className="study-metrics">
      {metrics.map(({ label, total }) => (
        <li key={label}>
          <span>{label}</span>
          <strong>
            <StudyNumber value={total} />
          </strong>
        </li>
      ))}
    </ul>
  );
}

function NextStudyTasks({ setId }: { setId: string }) {
  const now = new Date();
  const today = new Date(now.getTime() - now.getTimezoneOffset() * 60_000)
    .toISOString()
    .slice(0, 10);
  const plan = useQuery({
    queryKey: ['study-plan', setId, today],
    queryFn: () => send(`/api/study-sets/${setId}/plan?today=${today}`, studyPlanSchema),
  });
  return (
    <section aria-labelledby="next-study-heading" className="study-next">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="next-study-heading">Your next steps</h2>
        <Button asChild variant="ghost">
          <Link href={studyUrl('progress', setId)}>
            Open study plan <ArrowRight aria-hidden="true" />
          </Link>
        </Button>
      </div>
      {plan.isPending && <LibraryLoading label="Loading study recommendations" />}
      <ErrorMessage error={plan.error} />
      {plan.isError && (
        <Button variant="outline" onClick={() => plan.refetch()}>
          Try again
        </Button>
      )}
      {plan.data?.tasks.length === 0 && (
        <p className="text-muted-foreground">
          Practice a quiz to get recommendations based on your answers.
        </p>
      )}
      <ul className="study-task-list">
        {plan.data?.tasks.map((task) => (
          <li key={[task.title, task.quizId, task.activityId, task.date].join(':')}>
            <Link
              href={
                task.activityId
                  ? '/study/activities/' + task.activityId
                  : task.quizId
                    ? '/solo?quizId=' + task.quizId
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
  );
}

function StudyLibrary({
  email,
  initialSetId,
  initialView,
  isCreatingSet,
}: {
  email: string;
} & Omit<IStudyWorkspaceProps, 'hasGoogleError'>) {
  const heading = useRef<HTMLHeadingElement>(null);
  const createInput = useRef<HTMLInputElement>(null);
  const client = useQueryClient();
  const router = useRouter();
  const listKey = ['study-sets', email];
  const sets = useQuery({
    queryKey: listKey,
    queryFn: () => send('/api/study-sets', studySetSchema.array()),
  });
  const setId = initialSetId ?? sets.data?.[0]?.id;
  const details = useQuery({
    queryKey: ['study-set', setId, email],
    queryFn: () => send(`/api/study-sets/${setId}`, setDetailsSchema),
    enabled: Boolean(setId),
  });
  const createSet = useMutation({
    mutationFn: (title: string) => send('/api/study-sets', studySetSchema, json('POST', { title })),
    onSuccess: (set) => {
      client.setQueryData<IStudySet[]>(listKey, (current) => [set, ...(current ?? [])]);
      router.push(studyUrl('materials', set.id));
    },
  });
  const shouldCreate = isCreatingSet || sets.data?.length === 0;
  useEffect(() => {
    if (shouldCreate) createInput.current?.focus();
    else heading.current?.focus({ preventScroll: true });
  }, [shouldCreate, initialView, initialSetId]);
  function handleCreateSet(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    createSet.mutate(String(new FormData(event.currentTarget).get('title')));
  }
  const detail = details.data;
  const selected = detail?.study_sources.filter((source) => source.is_selected) ?? [];
  const headings: Record<TStudyView, string> = {
    overview: 'Study library',
    materials: 'Materials',
    quizzes: 'Quizzes',
    vocabulary: 'Vocabulary',
    progress: 'Progress',
  };
  return (
    <div className="study-module">
      <header className="study-module-heading">
        <div>
          <p className="study-eyebrow">{detail?.title ?? 'Your study space'}</p>
          <h1 id="library-title" ref={heading} tabIndex={-1}>
            {headings[initialView]}
          </h1>
          <p className="text-muted-foreground">
            {initialView === 'materials'
              ? 'Add and select the sources you want to study.'
              : initialView === 'quizzes'
                ? 'Build patient-centered practice from your selected materials.'
                : 'Pick up your practice, review vocabulary, and plan what comes next.'}
          </p>
        </div>
        {detail && initialView !== 'quizzes' && (
          <Button asChild className="min-h-11">
            <Link href={studyUrl('quizzes', detail.id)}>
              Build a quiz <ArrowRight aria-hidden="true" />
            </Link>
          </Button>
        )}
      </header>
      {sets.isPending && <LibraryLoading label="Loading study sets" />}
      <ErrorMessage error={sets.error} />
      {sets.isError && (
        <Button variant="outline" onClick={() => sets.refetch()}>
          Reload study sets
        </Button>
      )}
      {shouldCreate && (
        <section className="study-create" aria-labelledby="create-heading">
          <h2 id="create-heading">Start with a study set</h2>
          <p>Create a set for your next exam, then add notes, readings, or slides.</p>
          <form onSubmit={handleCreateSet} className="grid max-w-md gap-3">
            <label className={field}>
              New study set name
              <Input name="title" ref={createInput} className="h-11" required maxLength={100} />
            </label>
            <ErrorMessage error={createSet.error} />
            <Button className="min-h-11" disabled={createSet.isPending}>
              {createSet.isPending ? 'Creating…' : 'Create study set'}
            </Button>
          </form>
        </section>
      )}
      {!shouldCreate && (
        <>
          {setId && details.isPending && <LibraryLoading label="Loading study materials" />}
          <ErrorMessage error={details.error} />
          {details.isError && (
            <Button variant="outline" onClick={() => details.refetch()}>
              Reload study set
            </Button>
          )}
          {detail && (
            <>
              <StudySetOverview detail={detail} />
              {initialView === 'materials' && <StudyMaterials key={detail.id} detail={detail} />}
              {initialView === 'quizzes' && (
                <QuizPanel
                  key={detail.id}
                  setId={detail.id}
                  selectedCount={selected.length}
                  selectedTextCount={
                    selected.filter((source) =>
                      source.study_source_sections.some((section) => section.has_text),
                    ).length
                  }
                />
              )}
              {initialView === 'overview' && (
                <>
                  <nav aria-label="Study activities" className="study-launchers">
                    {[
                      { view: 'materials', label: 'Organize materials', Icon: FolderOpen },
                      { view: 'quizzes', label: 'Practice a quiz', Icon: Layers3 },
                      { view: 'vocabulary', label: 'Review vocabulary', Icon: BookOpen },
                    ].map((item) => (
                      <Link key={item.view} href={studyUrl(item.view as TStudyView, detail.id)}>
                        <item.Icon aria-hidden="true" />
                        <span>{item.label}</span>
                        <ArrowRight aria-hidden="true" className="ml-auto" />
                      </Link>
                    ))}
                  </nav>
                  <NextStudyTasks key={detail.id} setId={detail.id} />
                </>
              )}
              {(initialView === 'vocabulary' || initialView === 'progress') && (
                <Button asChild>
                  <Link href={studyUrl(initialView, detail.id)}>
                    Open {headings[initialView].toLowerCase()}
                  </Link>
                </Button>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}

/** Render the current account's library using the layout's shared query cache. */
export default function StudyWorkspace(props: IStudyWorkspaceProps) {
  const session = useQuery({
    queryKey: sessionKey,
    queryFn: () => send('/api/session', sessionSchema),
  });
  if (session.isPending) return <LibraryLoading label="Opening study library" />;
  if (session.isError) return <ErrorMessage error={session.error} />;
  if (!session.data.email)
    return (
      <SignIn isConfigured={session.data.isConfigured} hasGoogleError={props.hasGoogleError} />
    );
  return <StudyLibrary email={session.data.email} key={session.data.email} {...props} />;
}
