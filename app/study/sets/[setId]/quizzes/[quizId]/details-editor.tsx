'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { Button } from '@/app/components/ui/button';
import { Input } from '@/app/components/ui/input';
import { Textarea } from '@/app/components/ui/textarea';
import { json, send } from '@/app/study/requests';
import { quizDetailsInputSchema, quizDetailsResultSchema,
  type TOwnerQuiz, type TQuizDetailsInput } from '@/lib/quiz-detail';

interface IQuizDetailsEditorProps {
  details: TOwnerQuiz;
  endpoint: string;
  queryKey: string[];
  onClose: () => void;
  onLoadLatest: () => Promise<TOwnerQuiz | null>;
}

function editorFields({ quiz, publication }: TOwnerQuiz) {
  return {
    title: quiz.title,
    author: quiz.author ?? publication?.displayName ?? '',
    description: quiz.description ?? '',
    topic: quiz.topic ?? '',
    tags: quiz.tags?.join(', ') ?? '',
  };
}

/** Save quiz metadata against the revision the owner reviewed. */
export function QuizDetailsEditor({
  details, endpoint, queryKey, onClose, onLoadLatest,
}: IQuizDetailsEditorProps) {
  const [draft, setDraft] = useState(() => editorFields(details));
  const [baseMetadataVersion, setBaseMetadataVersion] = useState(details.metadataVersion);
  const [baseRevision, setBaseRevision] = useState(details.revision);
  const [loadError, setLoadError] = useState('');
  const [validationError, setValidationError] = useState('');
  const [isLoadingLatest, setLoadingLatest] = useState(false);
  const [hasLoadedLatest, setLoadedLatest] = useState(false);
  const title = useRef<HTMLInputElement>(null);
  const client = useQueryClient();
  const saved = editorFields(details);

  const save = useMutation({
    mutationFn: (fields: TQuizDetailsInput) =>
      send(endpoint, quizDetailsResultSchema, json('PATCH', {
        ...fields, revision: baseRevision, metadataVersion: baseMetadataVersion,
      })),
    onSuccess: ({ revision, metadataVersion }, fields) => {
      client.setQueryData<TOwnerQuiz>(queryKey, current => current && ({
        ...current, revision, metadataVersion,
        publication: current.publication && {
          ...current.publication, displayName: fields.author || current.publication.displayName,
        }, quiz: { ...current.quiz, ...fields },
      }));
      toast.success('Quiz details saved.');
      onClose();
    },
  });
  const isBusy = save.isPending || isLoadingLatest;
  const hasChanges = draft.author !== saved.author || draft.title !== saved.title || draft.description !== saved.description
    || draft.topic !== saved.topic || draft.tags !== saved.tags;

  useEffect(() => { title.current?.focus(); }, []);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isBusy || !hasChanges) return;
    const fields = quizDetailsInputSchema.safeParse({
      ...draft,
      tags: draft.tags.split(',').map(tag => tag.trim()).filter(Boolean),
    });
    if (!fields.success) {
      setValidationError('Enter a title and up to six distinct tags of 32 characters or fewer.');
      return;
    }
    setValidationError('');
    save.mutate(fields.data);
  }

  async function loadLatest() {
    setLoadingLatest(true);
    setLoadError('');
    try {
      const latest = await onLoadLatest();
      if (!latest) {
        setLoadError('Could not load the latest revision. Try again.');
        return;
      }
      setBaseRevision(latest.revision);
      setBaseMetadataVersion(latest.metadataVersion);
      setLoadedLatest(true);
      save.reset();
      requestAnimationFrame(() => title.current?.focus());
    } finally {
      setLoadingLatest(false);
    }
  }

  return (
    <form id="quiz-details-editor" onSubmit={submit} className="grid max-w-2xl gap-3"
      aria-labelledby="quiz-details-editor-heading">
      <h2 id="quiz-details-editor-heading" className="m-0 text-xl">Edit quiz details</h2>
      <p className="m-0 text-sm text-muted-foreground">
        Editing revision {baseRevision + 1}. {hasChanges ? 'Unsaved changes.' : 'All changes saved.'}
      </p>
      {hasLoadedLatest && (
        <p role="status" className="m-0 rounded-md bg-ward-mint p-2 text-sm text-primary">
          Latest saved title is {saved.title}. Review the saved details above before applying your draft.
        </p>
      )}
      <label className="grid gap-1 font-semibold">
        Quiz title
        <Input ref={title} required maxLength={180} value={draft.title} readOnly={isBusy}
          className="h-11" onChange={event => setDraft({ ...draft, title: event.target.value })} />
      </label>
      <label className="grid gap-1 font-semibold">
        Author
        <Input maxLength={60} value={draft.author} readOnly={isBusy} className="h-11"
          onChange={event => setDraft({ ...draft, author: event.target.value })} />
      </label>
      <p className="m-0 text-sm text-muted-foreground">
        Author and description updates save without a new quiz revision.
        {details.publication && ' These updates appear on the public page immediately.'}
      </p>
      <label className="grid gap-1 font-semibold">
        Description
        <Textarea maxLength={800} value={draft.description} readOnly={isBusy}
          onChange={event => setDraft({ ...draft, description: event.target.value })} />
      </label>
      <label className="grid gap-1 font-semibold">
        Topic
        <Input maxLength={80} value={draft.topic} readOnly={isBusy} className="h-11"
          onChange={event => setDraft({ ...draft, topic: event.target.value })} />
      </label>
      <label className="grid gap-1 font-semibold">
        Tags
        <Input maxLength={204} value={draft.tags} readOnly={isBusy} className="h-11"
          aria-describedby="quiz-tags-help"
          onChange={event => setDraft({ ...draft, tags: event.target.value })} />
      </label>
      <p id="quiz-tags-help" className="m-0 text-sm text-muted-foreground">
        Separate up to six tags with commas.
      </p>
      {(validationError || loadError || save.error) && (
        <p role="alert" className="m-0 text-destructive">
          {loadError || validationError || save.error?.message}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" className="min-h-11" disabled={isBusy || !hasChanges}>
          {save.isPending ? 'Saving…' : 'Save quiz details'}
        </Button>
        <Button type="button" variant="outline" className="min-h-11"
          disabled={isBusy} onClick={onClose}>Cancel</Button>
        {(save.isError || isLoadingLatest) && (
          <Button type="button" variant="outline" className="min-h-11"
            disabled={isBusy} onClick={() => void loadLatest()}>
            {isLoadingLatest ? 'Loading latest revision…' : 'Load latest revision'}
          </Button>
        )}
      </div>
    </form>
  );
}
