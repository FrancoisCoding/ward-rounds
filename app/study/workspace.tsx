'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRight } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, type FormEvent } from 'react';
import { StudyNumber } from '@/app/components/study-number';
import { Button } from '@/app/components/ui/button';
import { Input } from '@/app/components/ui/input';
import { Skeleton } from '@/app/components/ui/skeleton';
import { setDetailsSchema, studySetSchema, type IStudySet } from '@/lib/study-contract';
import { studyUrl, type TStudyView } from '@/lib/study-navigation';
import { StudyOverview } from './overview';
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
        {detail && initialView === 'materials' && (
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
              {initialView !== 'overview' && <StudySetOverview detail={detail} />}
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
              {initialView === 'overview' && <StudyOverview key={detail.id} setId={detail.id} />}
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
