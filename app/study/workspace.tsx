'use client';

import { QueryClient, QueryClientProvider, useMutation, useQuery, useQueryClient }
  from '@tanstack/react-query';
import { ArrowRight, BookOpen, CheckCheck, ClipboardList, FolderOpen, Layers3,
  LogOut, Plus } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Button } from '@/app/components/ui/button';
import { Card, CardContent, CardHeader } from '@/app/components/ui/card';
import { Input } from '@/app/components/ui/input';
import { Skeleton } from '@/app/components/ui/skeleton';
import { setDetailsSchema, studySetSchema, type IStudySet } from '@/lib/study-contract';
import wardArtwork from '@/public/sample-ward.webp';
import { StudyMaterials } from './materials';
import QuizPanel from './quiz-panel';
import { json, send } from './requests';
import { SignIn } from './sign-in';
import { ErrorMessage, field, sessionKey, sessionSchema, type ISetDetails } from './study-ui';

function LibraryLoading({ label }: { label: string }) {
  return (
    <div className="grid gap-3" role="status" aria-label={label}>
      <Skeleton className="h-12 w-full motion-reduce:animate-none" />
      <Skeleton className="h-28 w-full motion-reduce:animate-none" />
    </div>
  );
}

function StudySetOverview({ detail }: { detail: ISetDetails }) {
  const sources = detail.study_sources;
  const metrics = [
    { label: 'Materials', total: sources.length, Icon: Layers3, tone: 'bg-ward-mint text-primary' },
    { label: 'Selected', total: sources.filter(source => source.is_selected).length,
      Icon: CheckCheck, tone: 'bg-ward-lavender text-[#533f74]' },
    { label: 'Readable sections', Icon: BookOpen, tone: 'bg-[#f9ebd5] text-[#714917]',
      total: sources.reduce((sum, source) => sum
        + source.study_source_sections.filter(section => section.has_text).length, 0) },
  ];

  return (
    <div className="mb-4">
      <nav aria-label="More study activities" className="mb-3 flex flex-wrap gap-2">
        <Button asChild variant="outline" className="min-h-11">
          <Link href={'/study/sets/' + detail.id + '/activities?kind=vocabulary'}>Vocabulary</Link>
        </Button>
        <details className="text-sm">
          <summary className="inline-flex min-h-11 cursor-pointer items-center text-muted-foreground">
            Study history
          </summary>
          <Link className="toplink inline-flex min-h-11 items-center"
            href={'/study/sets/' + detail.id + '/activities?kind=scenario'}>
            Earlier patient scenarios
          </Link>
        </details>
      </nav>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="m-0 text-2xl break-words sm:text-3xl">{detail.title}</h2>
        <Button asChild variant="outline" className="min-h-11">
          <Link href={'/study/sets/' + detail.id + '/plan'}>Progress &amp; study plan</Link>
        </Button>
      </div>
      <ul role="list" aria-label="Study set overview" className="m-0 list-none p-0 grid grid-cols-3 overflow-hidden rounded-xl border border-border bg-card">
        {metrics.map(({ label, total, Icon, tone }) => (
          <li key={label} className="flex min-w-0 flex-col items-start gap-1 border-r border-border
              px-2.5 py-2.5 last:border-r-0 sm:flex-row sm:items-center sm:gap-3 sm:px-4">
            <span className={`grid size-8 shrink-0 place-items-center rounded-lg ${tone}`}>
              <Icon aria-hidden="true" className="size-4" />
            </span>
            <div className="min-w-0">
              <span className="block text-xs font-medium leading-tight text-muted-foreground">{label}</span>
              <strong className="block text-xl leading-tight font-bold tabular-nums">{total}</strong>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

function StudyLibrary({ email, initialSetId }: { email: string; initialSetId?: string }) {
  const [activeId, setActiveId] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const createInput = useRef<HTMLInputElement>(null);
  const createTrigger = useRef<HTMLButtonElement>(null);
  const client = useQueryClient();
  const listKey = ['study-sets', email];
  const sets = useQuery({ queryKey: listKey, queryFn: () => send('/api/study-sets', studySetSchema.array()) });
  const setId = activeId ?? sets.data?.find(set => set.id === initialSetId)?.id
    ?? sets.data?.[0]?.id;
  const details = useQuery({
    queryKey: ['study-set', setId, email],
    queryFn: () => send(`/api/study-sets/${setId}`, setDetailsSchema),
    enabled: Boolean(setId),
  });
  const createSet = useMutation({
    mutationFn: (title: string) => send('/api/study-sets', studySetSchema, json('POST', { title })),
    onSuccess: set => {
      client.setQueryData<IStudySet[]>(listKey, current => [set, ...(current ?? [])]);
      setActiveId(set.id);
      setShowCreate(false);
      requestAnimationFrame(() => createTrigger.current?.focus());
    },
  });
  const router = useRouter();
  const signOut = useMutation({
    mutationFn: () => send('/api/session', sessionSchema, { method: 'DELETE' }),
    onSuccess: session => {
      router.refresh();
      client.removeQueries({ queryKey: ['study-set'] });
      client.removeQueries({ queryKey: ['study-sets'] });
      client.removeQueries({ queryKey: ['quiz-jobs'] });
      client.removeQueries({ queryKey: ['quiz-preview'] });
      client.removeQueries({ queryKey: ['quiz-highlights'] });
      client.setQueryData(sessionKey, session);
    },
  });
  useEffect(() => heading.current?.focus({ preventScroll: true }), []);
  useEffect(() => {
    if (showCreate) createInput.current?.focus();
  }, [showCreate]);

  function handleCreateSet(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    createSet.mutate(String(data.get('title')));
  }

  const detail = details.data;
  const selected = detail?.study_sources.filter(source => source.is_selected) ?? [];
  return (
    <div className="study-grid">
      <section aria-labelledby="library-title" className="study-cover library-cover rounded-2xl
          px-4 py-6 text-white sm:px-8 sm:py-9">
        <Image className="library-cover-art" src={wardArtwork} alt="" priority
          sizes="(max-width: 640px) 55vw, 45vw" unoptimized />
        <div className="relative max-w-lg">
          <h1 className="library-heading mb-2 text-white" id="library-title"
            ref={heading} tabIndex={-1}>Study library</h1>
          <p className="mb-4 max-w-[24ch] text-sm text-[#eef6e8] sm:mb-5 sm:text-base">
            Turn your class materials into practice rounds.
          </p>
          <Button asChild className="min-h-11 bg-ward-lime font-bold text-ward-forest
              hover:bg-[#eef5c9] focus-visible:ring-white">
            {detail ? <a href="#generation-heading">Build a quiz <ArrowRight aria-hidden="true" /></a>
              : <Link href="/sample">Try the sample ward <ArrowRight aria-hidden="true" /></Link>}
          </Button>
        </div>
      </section>

      <aside className="study-navigation grid min-w-0 gap-3" aria-label="Study set navigation">
        <Card className="gap-3 py-4">
          <CardHeader className="flex flex-wrap items-center justify-between gap-1 px-3 sm:px-4">
            <h2 id="sets-heading" className="m-0 flex items-center gap-2 text-base">
              <FolderOpen aria-hidden="true" className="size-4 text-primary" /> Your study sets
            </h2>
            {!!sets.data?.length && (
              <Button ref={createTrigger} variant="ghost" size="sm" className="min-h-11"
                aria-expanded={showCreate} onClick={() => setShowCreate(open => !open)}>
                <Plus aria-hidden="true" /> New set
              </Button>
            )}
          </CardHeader>
          <CardContent className="grid gap-3 px-3 sm:px-4">
            {sets.isPending && <LibraryLoading label="Loading study sets" />}
            <ErrorMessage error={sets.error} />
            {!!sets.data?.length && (
              <ul className="m-0 grid max-h-64 list-none gap-1 overflow-y-auto p-1 lg:max-h-96"
                aria-labelledby="sets-heading">
                {sets.data.map(set => (
                  <li key={set.id} className="min-w-0">
                    <Button variant="ghost" aria-pressed={set.id === setId}
                      className="h-auto min-h-11 w-full justify-start text-left whitespace-normal
                        aria-pressed:bg-ward-mint aria-pressed:text-primary"
                      onClick={() => setActiveId(set.id)}>
                      <BookOpen aria-hidden="true" />
                      <span className="min-w-0 break-words">{set.title}</span>
                    </Button>
                  </li>
                ))}
              </ul>
            )}
            {(showCreate || sets.data?.length === 0) && (
              <form onSubmit={handleCreateSet} className="grid gap-2">
                <label className={field}>
                  New study set name
                  <Input name="title" ref={createInput} className="h-11" required maxLength={100} />
                </label>
                <ErrorMessage error={createSet.error} />
                <Button className="min-h-11" disabled={createSet.isPending}>
                  {createSet.isPending ? 'Creating…' : 'Create study set'}
                </Button>
              </form>
            )}
          </CardContent>
        </Card>
        <div className="justify-self-start">
          <Button variant="ghost" className="min-h-11 text-muted-foreground"
            onClick={() => signOut.mutate()} disabled={signOut.isPending}>
            <LogOut aria-hidden="true" /> {signOut.isPending ? 'Signing out…' : 'Sign out'}
          </Button>
          <ErrorMessage error={signOut.error} />
        </div>
      </aside>

      <div className="study-content min-w-0">
        {setId && details.isPending && <LibraryLoading label="Loading study materials" />}
        <ErrorMessage error={details.error} />
        {sets.data?.length === 0 && (
          <Card className="gap-3 bg-ward-mint/50">
            <CardContent className="flex items-start gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-card text-primary">
                <ClipboardList aria-hidden="true" />
              </span>
              <div>
                <h2 className="mb-1 text-xl">Start with a study set</h2>
                <p className="m-0 text-sm text-muted-foreground">
                  Create a set for your next exam, then add notes, readings, or slides.
                </p>
              </div>
            </CardContent>
          </Card>
        )}
        {detail && (
          <>
            <StudySetOverview detail={detail} />
            <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
              <StudyMaterials key={`materials-${detail.id}`} detail={detail} />
              <QuizPanel key={`quizzes-${detail.id}`} setId={detail.id}
                selectedCount={selected.length}
                selectedTextCount={selected.filter(source =>
                  source.study_source_sections.some(section => section.has_text)).length} />
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function SessionGate({ hasGoogleError, initialSetId }: {
  hasGoogleError: boolean; initialSetId?: string;
}) {
  const session = useQuery({ queryKey: sessionKey, queryFn: () => send('/api/session', sessionSchema) });
  if (session.isPending) return <LibraryLoading label="Opening study library" />;
  if (session.isError) return <ErrorMessage error={session.error} />;
  if (!session.data.email) {
    return <SignIn isConfigured={session.data.isConfigured} hasGoogleError={hasGoogleError} />;
  }
  return <StudyLibrary email={session.data.email} key={session.data.email}
    initialSetId={initialSetId} />;
}

export default function StudyWorkspace({ hasGoogleError, initialSetId }: {
  hasGoogleError: boolean; initialSetId?: string;
}) {
  const [client] = useState(() => new QueryClient({
    defaultOptions: { queries: { retry: false } },
  }));
  return (
    <QueryClientProvider client={client}>
      <SessionGate hasGoogleError={hasGoogleError} initialSetId={initialSetId} />
    </QueryClientProvider>
  );
}
