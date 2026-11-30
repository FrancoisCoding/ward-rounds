'use client';

import { QueryClient, QueryClientProvider, useMutation, useQuery, useQueryClient }
  from '@tanstack/react-query';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { BookOpen, FileUp, LibraryBig, NotebookPen } from 'lucide-react';
import {
  MAX_NOTE_LENGTH, MAX_SOURCE_BYTES, SUPPORTED_FILES, type IStudySet, type IStudySource,
} from '@/lib/study-contract';
import QuizPanel from './quiz-panel';
import { json, send } from './requests';

interface ISession {
  email: string | null;
  isConfigured: boolean;
}

interface ISetDetails extends IStudySet {
  study_sources: IStudySource[];
}

const panel = 'rounded-2xl border border-ward-line bg-ward-paper p-4 sm:p-6';
const field = 'mb-4 grid gap-1.5 text-sm font-bold';
const inputStyle = 'min-h-11 w-full rounded-md border border-[#74887f] bg-ward-paper px-3 py-2';
const sessionKey = ['pilot-session'];

function ErrorMessage({ error }: { error: Error | null }) {
  return error && <p className="font-bold text-[#9b302a]" role="alert">{error.message}</p>;
}

function SignIn({ isConfigured, hasGoogleError }: {
  isConfigured: boolean;
  hasGoogleError: boolean;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  const client = useQueryClient();
  const signIn = useMutation({
    mutationFn: (data: { email: string; password: string }) =>
      send<ISession>('/api/session', json('POST', data)),
    onSuccess: (session) => client.setQueryData(sessionKey, session),
  });
  const googleSignIn = useMutation({
    mutationFn: () => send<{ url: string }>('/api/session/google', { method: 'POST' }),
    onSuccess: ({ url }) => window.location.assign(url),
  });
  useEffect(() => heading.current?.focus(), []);

  function handleSignIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    signIn.mutate({ email: String(data.get('email')), password: String(data.get('password')) });
  }

  return (
    <section className={`${panel} mx-auto max-w-lg`}>
      <p className="eyebrow"><LibraryBig aria-hidden="true" /> Private pilot</p>
      <h1 className="text-[clamp(2rem,6vw,3rem)]" ref={heading} tabIndex={-1}>
        Sign in to Ward Rounds
      </h1>
      <p className="text-ward-muted">Use your pilot account to open your study library.</p>
      {!isConfigured && <p role="status">Pilot sign-in is unavailable right now.</p>}
      {hasGoogleError && (
        <p className="font-bold text-[#9b302a]" role="alert">
          Google sign-in could not be completed. Try again with your pilot account.
        </p>
      )}
      <button className="mt-4 min-h-11 w-full cursor-pointer rounded-md border border-ward-line
          bg-ward-paper px-4 py-2 font-bold hover:bg-ward-mint disabled:cursor-default"
        disabled={!isConfigured || googleSignIn.isPending} onClick={() => googleSignIn.mutate()}>
        {googleSignIn.isPending ? 'Connecting to Google…' : 'Continue with Google'}
      </button>
      <ErrorMessage error={googleSignIn.error} />
      <form className="mt-5" onSubmit={handleSignIn}>
        <label className={field}>
          Email
          <input className={inputStyle} type="email" name="email"
            autoComplete="username" required />
        </label>
        <label className={field}>
          Password
          <input className={inputStyle} type="password" name="password"
            autoComplete="current-password" required maxLength={256} />
        </label>
        <ErrorMessage error={signIn.error} />
        <button className="primary" disabled={!isConfigured || signIn.isPending}>
          {signIn.isPending ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
    </section>
  );
}

function SourceList({ detail, onReplace }: {
  detail: ISetDetails;
  onReplace: (source: IStudySource, trigger: HTMLButtonElement) => void;
}) {
  const client = useQueryClient();
  const selection = useMutation({
    mutationFn: (source: IStudySource) => send(`/api/study-sets/${detail.id}`, json('PATCH', {
      id: source.id,
      is_selected: !source.is_selected,
    })),
    onSuccess: () => client.invalidateQueries({ queryKey: ['study-set', detail.id] }),
  });
  const pendingSource = selection.isPending ? selection.variables : undefined;
  const sources = detail.study_sources.map(source => source.id === pendingSource?.id
    ? { ...source, is_selected: !pendingSource.is_selected }
    : source);
  const count = sources.filter(source => source.is_selected).length;
  const requiresReview = detail.study_sources.some(source =>
    source.study_source_sections.some(section => section.status !== 'ready'),
  );

  return (
    <section className={panel} aria-labelledby="materials-heading">
      <h2 id="materials-heading">Study materials</h2>
      <p className="text-ward-muted" aria-live="polite">{count} selected for quiz generation</p>
      {requiresReview && (
        <p className="text-ward-muted" role="status">
          Some sections need visual reading or a clearer source. Open a source to review it.
        </p>
      )}
      <ErrorMessage error={selection.error} />
      {detail.study_sources.length === 0 && (
        <p>Add a file or paste notes to start this study set.</p>
      )}
      <ul className="grid list-none gap-3 p-0">
        {sources.map(source => (
          <li key={source.id} className="rounded-xl border border-ward-line px-3 py-2 sm:px-4">
            <label className="flex min-h-11 cursor-pointer items-center gap-3">
              <input type="checkbox" checked={source.is_selected} aria-disabled={selection.isPending}
                className="size-5 shrink-0 accent-ward-teal"
                onChange={() => {
                  if (!selection.isPending) selection.mutate(source);
                }} />
              <span className="font-bold [overflow-wrap:anywhere]">{source.title}</span>
            </label>
            <details className="ml-8 text-sm text-ward-muted">
              <summary className="min-h-11 cursor-pointer py-3">
                {source.study_source_sections.length} source sections
              </summary>
              <ul className="mt-0 list-disc pl-5">
                {source.study_source_sections.toSorted((a, b) => a.position - b.position)
                  .map(section => (
                    <li key={section.position}>
                      {section.label} · {section.status === 'ready'
                        ? source.kind === 'pdf' ? 'Text extracted, visual details pending'
                          : 'Text extracted'
                        : section.status === 'unreadable' ? 'Could not read'
                        : 'Visual reading pending'}
                    </li>
                  ))}
              </ul>
            </details>
            <button className="ml-8 min-h-11 cursor-pointer border-0 bg-transparent p-0
                text-sm font-bold text-ward-teal underline underline-offset-4"
              onClick={event => onReplace(source, event.currentTarget)}
              aria-label={`Replace source ${source.title}`}>
              Replace source
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function AddSource({ setId, replacement, onReplaceFinished }: {
  setId: string;
  replacement: IStudySource | null;
  onReplaceFinished: () => void;
}) {
  const [mode, setMode] = useState<'file' | 'text'>(replacement?.kind === 'text' ? 'text' : 'file');
  const heading = useRef<HTMLHeadingElement>(null);
  const client = useQueryClient();
  const addSource = useMutation({
    mutationFn: (data: FormData) => send(`/api/study-sets/${setId}`, {
      method: 'POST',
      body: data,
    }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['study-set', setId] }),
  });

  useEffect(() => {
    if (replacement) heading.current?.focus();
  }, [replacement]);

  function handleAddSource(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    if (replacement) data.set('replacesId', replacement.id);
    addSource.mutate(data, {
      onSuccess: () => {
        form.reset();
        if (replacement) onReplaceFinished();
      },
    });
  }

  return (
    <section className={panel} aria-labelledby="add-source-heading">
      <h2 id="add-source-heading" ref={heading} tabIndex={-1}>
        {replacement ? 'Replace source' : 'Add a source'}
      </h2>
      {replacement && (
        <p className="text-ward-muted [overflow-wrap:anywhere]">
          Upload or paste a new version of {replacement.title}.
          The previous version stays in the set and is deselected.
        </p>
      )}
      <fieldset className="mb-4 flex flex-wrap gap-2" disabled={addSource.isPending}>
        <legend className="sr-only">Source type</legend>
        {(['file', 'text'] as const).map(value => (
          <label key={value} className="flex min-h-11 cursor-pointer items-center gap-2
              rounded-md border border-ward-line px-3 has-checked:bg-ward-mint">
            <input type="radio" name="source-type" checked={mode === value}
              onChange={() => { setMode(value); addSource.reset(); }}
              className="accent-ward-teal" />
            {value === 'file' ? <FileUp aria-hidden="true" /> : <NotebookPen aria-hidden="true" />}
            {value === 'file' ? 'Upload a file' : 'Paste notes'}
          </label>
        ))}
      </fieldset>
      <form onSubmit={handleAddSource}>
        <label className={field}>
          {mode === 'file' ? 'Source title (optional)' : 'Source title'}
          <input className={inputStyle} name="title" maxLength={200} required={mode === 'text'}
            defaultValue={replacement?.title} />
        </label>
        {mode === 'file' ? (
          <label className={field}>
            File
            <input className={`${inputStyle} file:mr-3 file:font-bold`} type="file"
              name="file" accept={SUPPORTED_FILES} required
              aria-describedby="file-types"
              onChange={event => {
                const size = event.target.files?.[0]?.size ?? 0;
                event.target.setCustomValidity(size > MAX_SOURCE_BYTES
                  ? 'Choose a file up to 6 MB.'
                  : '');
              }} />
            <span className="font-normal text-ward-muted" id="file-types">
              PPTX, PDF, JPG, PNG, WebP, or TXT. Up to 6 MB per file.
            </span>
          </label>
        ) : (
          <label className={field}>
            Notes or learning objectives
            <textarea className={inputStyle} name="text" maxLength={MAX_NOTE_LENGTH}
              required rows={5} />
          </label>
        )}
        <ErrorMessage error={addSource.error} />
        {addSource.isSuccess && <p role="status">Source added.</p>}
        <button className="primary" disabled={addSource.isPending}>
          {addSource.isPending ? 'Saving source…' : replacement ? 'Save replacement' : 'Add source'}
        </button>
        {replacement && (
          <button type="button" className="ml-3 min-h-11 cursor-pointer px-2 text-ward-teal"
            onClick={onReplaceFinished} disabled={addSource.isPending}>
            Cancel replacement
          </button>
        )}
      </form>
    </section>
  );
}

function StudyLibrary({ email }: { email: string }) {
  const [activeId, setActiveId] = useState<string | null>(null);
  const [replacement, setReplacement] = useState<IStudySource | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const replacementTrigger = useRef<HTMLButtonElement | null>(null);
  const client = useQueryClient();
  const listKey = ['study-sets', email];
  const sets = useQuery({ queryKey: listKey, queryFn: () => send<IStudySet[]>('/api/study-sets') });
  const setId = activeId ?? sets.data?.[0]?.id;
  const details = useQuery({
    queryKey: ['study-set', setId, email],
    queryFn: () => send<ISetDetails>(`/api/study-sets/${setId}`),
    enabled: Boolean(setId),
  });
  const createSet = useMutation({
    mutationFn: (title: string) => send<IStudySet>('/api/study-sets', json('POST', { title })),
    onSuccess: (set) => {
      client.setQueryData<IStudySet[]>(listKey, current => [set, ...(current ?? [])]);
      setActiveId(set.id);
      setReplacement(null);
    },
  });
  const signOut = useMutation({
    mutationFn: () => send<ISession>('/api/session', { method: 'DELETE' }),
    onSuccess: (session) => {
      client.removeQueries({ queryKey: ['study-set'] });
      client.removeQueries({ queryKey: ['study-sets'] });
      client.removeQueries({ queryKey: ['quiz-jobs'] });
      client.removeQueries({ queryKey: ['quiz-preview'] });
      client.setQueryData(sessionKey, session);
    },
  });
  useEffect(() => heading.current?.focus(), []);

  function handleCreateSet(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    createSet.mutate(String(data.get('title')), { onSuccess: () => form.reset() });
  }

  return (
    <>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="eyebrow"><BookOpen aria-hidden="true" /> Pilot workspace</p>
          <h1 className="text-[clamp(2.5rem,7vw,4rem)]" ref={heading} tabIndex={-1}>
            Study library
          </h1>
          <p className="text-ward-muted">Keep each exam’s notes and readings together.</p>
        </div>
        <div>
          <button className="min-h-11 cursor-pointer rounded-md border border-ward-line px-3
              font-bold hover:bg-ward-mint"
            onClick={() => signOut.mutate()} disabled={signOut.isPending}>
            {signOut.isPending ? 'Signing out…' : 'Sign out'}
          </button>
          <ErrorMessage error={signOut.error} />
        </div>
      </div>
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(16rem,1fr)_minmax(0,2fr)]">
        <section className={panel} aria-labelledby="sets-heading">
          <h2 id="sets-heading">Your study sets</h2>
          {sets.isPending && <p role="status">Loading study sets…</p>}
          <ErrorMessage error={sets.error} />
          {sets.data?.length === 0 && <p>Create a set for your next exam.</p>}
          <ul className="mb-5 grid list-none gap-2 p-0">
            {sets.data?.map(set => (
              <li key={set.id}>
                <button className="min-h-11 w-full cursor-pointer rounded-lg border
                    border-ward-line px-3 py-2 text-left font-bold hover:bg-ward-mint
                    aria-pressed:bg-ward-mint [overflow-wrap:anywhere]"
                  aria-pressed={set.id === setId} onClick={() => {
                    setActiveId(set.id);
                    setReplacement(null);
                  }}>
                  {set.title}
                </button>
              </li>
            ))}
          </ul>
          <form onSubmit={handleCreateSet}>
            <label className={field}>
              New study set name
              <input className={inputStyle} name="title" required maxLength={100} />
            </label>
            <ErrorMessage error={createSet.error} />
            <button className="primary" disabled={createSet.isPending}>
              {createSet.isPending ? 'Creating…' : 'Create study set'}
            </button>
          </form>
        </section>
        <div className="grid min-w-0 gap-4">
          {setId && details.isPending && <p role="status">Loading study materials…</p>}
          <ErrorMessage error={details.error} />
          {details.data && (
            <>
              <h2 className="m-0 [overflow-wrap:anywhere]">{details.data.title}</h2>
              <SourceList detail={details.data} onReplace={(source, trigger) => {
                replacementTrigger.current = trigger;
                setReplacement(source);
              }} />
              <AddSource key={`${details.data.id}:${replacement?.id ?? 'new'}`}
                setId={details.data.id} replacement={replacement}
                onReplaceFinished={() => {
                  setReplacement(null);
                  requestAnimationFrame(() => replacementTrigger.current?.focus());
                }} />
              <QuizPanel key={details.data.id} setId={details.data.id}
                selectedCount={details.data.study_sources.filter(source => source.is_selected)
                  .length} />
            </>
          )}
        </div>
      </div>
    </>
  );
}

function SessionGate({ hasGoogleError }: { hasGoogleError: boolean }) {
  const session = useQuery({ queryKey: sessionKey, queryFn: () => send<ISession>('/api/session') });
  if (session.isPending) return <p role="status">Opening study library…</p>;
  if (session.isError) return <ErrorMessage error={session.error} />;
  if (!session.data.email) {
    return <SignIn isConfigured={session.data.isConfigured} hasGoogleError={hasGoogleError} />;
  }
  return <StudyLibrary email={session.data.email} key={session.data.email} />;
}

export default function StudyWorkspace({ hasGoogleError }: { hasGoogleError: boolean }) {
  const [client] = useState(() => new QueryClient({
    defaultOptions: { queries: { retry: false } },
  }));
  return (
    <QueryClientProvider client={client}><SessionGate hasGoogleError={hasGoogleError} />
    </QueryClientProvider>
  );
}
