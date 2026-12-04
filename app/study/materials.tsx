'use client';

import { hasReadableSourceText } from '@/lib/study-contract';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  ChevronDown,
  FileImage,
  FileText,
  FileUp,
  Layers3,
  NotebookPen,
  LoaderCircle,
  Plus,
  Presentation,
} from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import { Badge } from '@/app/components/ui/badge';
import { Button } from '@/app/components/ui/button';
import { Card, CardContent, CardHeader } from '@/app/components/ui/card';
import { Input } from '@/app/components/ui/input';
import { Progress } from '@/app/components/ui/progress';
import { Textarea } from '@/app/components/ui/textarea';
import {
  MAX_NOTE_LENGTH,
  MAX_SOURCE_TITLE_LENGTH,
  sourceUploadTicketSchema,
  type IStudySource,
} from '@/lib/study-contract';
import { useStudyMaterials } from './use-study-materials';
import { FileUploadField } from './file-upload-field';
import { uploadChunks } from './chunked-upload';
import { idResponse, json, send } from './requests';
import { RenameSource } from './rename-source';
import { ErrorMessage, field, type ISetDetails } from './study-ui';

const sourceTypes = {
  pptx: { label: 'Slides', Icon: Presentation, tone: 'bg-background text-muted-foreground' },
  pdf: { label: 'PDF', Icon: FileText, tone: 'bg-background text-muted-foreground' },
  text: { label: 'Notes', Icon: NotebookPen, tone: 'bg-ward-mint text-primary' },
  image: { label: 'Image', Icon: FileImage, tone: 'bg-background text-muted-foreground' },
};

function SourceList({ detail, onReplace }: {
  detail: ISetDetails;
  onReplace: (source: IStudySource, trigger: HTMLButtonElement) => void;
}) {
  const [renameId, setRenameId] = useState<string | null>(null);
  const renameTrigger = useRef<HTMLButtonElement>(null);
  const materials = useStudyMaterials(detail.id);
  const pendingSource = materials.pendingSelection;
  const sources = detail.study_sources.map(source => source.id === pendingSource?.id
    ? { ...source, is_selected: pendingSource.is_selected }
    : source);
  const count = sources.filter(source => source.is_selected).length;
  const requiresReview = detail.study_sources.some(source =>
    source.study_source_sections.some(section => !hasReadableSourceText(section)),
  );

  function handleFinishRename() {
    renameTrigger.current?.focus();
    setRenameId(null);
  }

  return (
    <>
      {sources.length > 0 && (
        <p className="mb-2 text-sm text-muted-foreground" aria-live="polite">
          <span className="font-semibold text-primary">{count} selected for quiz generation</span>
        </p>
      )}
      {requiresReview && (
        <p className="rounded-lg bg-[#fbf1dd] px-3 py-2 text-sm text-[#684818]" role="status">
          Some sections have missing or unreadable text. Check the original or paste a transcript
          to include it in a quiz.
        </p>
      )}
      <ErrorMessage error={materials.selectionError} />
      {materials.selectionError && <Button variant="outline" onClick={materials.handleRetrySelection}>Retry selection</Button>}
      {sources.length > 0 && <ul className="m-0 grid list-none divide-y divide-border p-0">
        {sources.map(source => {
          const { Icon, label, tone } = sourceTypes[source.kind];
          const sectionCount = source.study_source_sections.length;
          return (
          <li key={source.id} className="py-2">
            <div className="flex items-start justify-between gap-2">
              <label className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-2">
                <input type="checkbox" checked={source.is_selected}
                  disabled={materials.isSelectionPending || materials.isGenerationSubmitting}
                  className="size-4 shrink-0 accent-ward-teal"
                  onChange={() => {
                    if (!materials.isSelectionPending) materials.handleSelection(source.id, !source.is_selected);
                  }} />
                <span className={`grid size-9 shrink-0 place-items-center rounded-lg ${tone}`}>
                  <Icon aria-hidden="true" className="size-[18px]" />
                </span>
                <span className="min-w-0 text-sm font-bold [overflow-wrap:anywhere]">
                  {source.title}
                </span>
              </label>
              <Badge variant="secondary" className={`mt-3 ${tone}`}>{label}</Badge>
            </div>
            <div className="ml-6 flex flex-wrap items-start justify-between gap-x-1">
            <details className="library-disclosure min-w-0 text-sm text-muted-foreground">
              <summary className="inline-flex min-h-11 cursor-pointer items-center gap-1">
                <ChevronDown aria-hidden="true" className="size-4" />
                {sectionCount} source {sectionCount === 1 ? 'section' : 'sections'}
              </summary>
              <Link prefetch={false} href={'/study/sources/' + source.id}
                className="toplink text-primary">Open source</Link>
              <ul className="mt-0 list-disc pl-5">
                {source.study_source_sections.toSorted((a, b) => a.position - b.position)
                  .map(section => (
                    <li key={section.position}>
                      {section.label} · {hasReadableSourceText(section)
                        ? 'Text extracted'
                        : section.status === 'unreadable' ? 'Could not read'
                        : 'No extracted text'}
                    </li>
                  ))}
              </ul>
            </details>
            <div className="flex flex-wrap gap-1">
              <Button variant="ghost" size="sm" className="min-h-11 text-primary"
                aria-expanded={renameId === source.id}
                aria-controls={renameId === source.id ? `rename-source-${source.id}` : undefined}
                aria-label={`Rename source ${source.title}`}
                ref={renameId === source.id ? renameTrigger : undefined}
                disabled={renameId !== null && renameId !== source.id}
                onClick={() => { if (renameId !== source.id) setRenameId(source.id); }}>
                Rename
              </Button>
              <Button variant="ghost" size="sm" className="min-h-11 text-primary"
                onClick={event => onReplace(source, event.currentTarget)}
                aria-label={`Replace source ${source.title}`}>
                Replace source
              </Button>
            </div>
            </div>
            {renameId === source.id && (
              <RenameSource source={source} setId={detail.id} onFinished={handleFinishRename} />
            )}
          </li>
          );
        })}
      </ul>}
    </>
  );
}

function AddSource({
  setId,
  replacement,
  onFinished,
  shouldFocus,
}: {
  setId: string;
  replacement: IStudySource | null;
  onFinished: () => void;
  shouldFocus: boolean;
}) {
  const [mode, setMode] = useState<'file' | 'text'>(replacement?.kind === 'text' ? 'text' : 'file');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const activeUpload = useRef<AbortController | null>(null);
  const pendingUpload = useRef<{ signature: string; id: string } | null>(null);
  const client = useQueryClient();
  const addSource = useMutation({
    mutationFn: async (data: FormData) => {
      const controller = new AbortController();
      activeUpload.current = controller;
      const { signal } = controller;
      const setEndpoint = `/api/study-sets/${setId}`;
      const file = data.get('file');
      setProgress(null);
      if (!(file instanceof File)) {
        return send(setEndpoint, idResponse, { method: 'POST', body: data, signal });
      }
      const details = {
        filename: file.name,
        title: String(data.get('title') ?? '').trim(),
        byteCount: file.size,
        replacesId: replacement?.id ?? null,
      };
      const signature = JSON.stringify([details, file.lastModified]);
      if (pendingUpload.current?.signature !== signature) {
        pendingUpload.current = { signature, id: crypto.randomUUID() };
      }
      setProgress(0);
      const uploadEndpoint = `${setEndpoint}/uploads`;
      const ticket = await send(uploadEndpoint, sourceUploadTicketSchema, {
        ...json('POST', { ...details, id: pendingUpload.current.id }),
        signal,
      });
      if (!ticket.isStored) await uploadChunks(file, ticket, signal, setProgress);
      setProgress(100);
      return send(uploadEndpoint, idResponse, { ...json('PATCH', { id: ticket.id }), signal });
    },
    onSuccess: async () => {
      toast.success(replacement ? 'Source replaced.' : 'Source added.');
      await client.invalidateQueries({ queryKey: ['study-set', setId] });
      onFinished();
    },
  });

  useEffect(() => {
    if (replacement || shouldFocus) heading.current?.focus();
  }, [replacement, shouldFocus]);
  useEffect(() => () => activeUpload.current?.abort(), []);

  function handleAddSource(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    if (mode === 'file') {
      if (!selectedFile) return;
      data.set('file', selectedFile);
    }
    if (replacement) data.set('replacesId', replacement.id);
    addSource.mutate(data, {
      onSuccess: () => {
        pendingUpload.current = null;
        setProgress(null);
        setSelectedFile(null);
        form.reset();
      },
    });
  }

  return (
    <section
      className="rounded-xl border border-border bg-background p-3 sm:p-4"
      aria-labelledby="add-source-heading"
      id="source-editor"
    >
      <h3 className="text-base" id="add-source-heading" ref={heading} tabIndex={-1}>
        {replacement ? 'Replace source' : 'Add a source'}
      </h3>
      {replacement && (
        <p className="text-sm text-muted-foreground [overflow-wrap:anywhere]">
          Upload or paste a new version of {replacement.title}. The previous version stays in the
          set and is deselected.
        </p>
      )}
      <fieldset className="mb-4 flex flex-wrap gap-2" disabled={addSource.isPending}>
        <legend className="sr-only">Source type</legend>
        {(['file', 'text'] as const).map((value) => (
          <label
            key={value}
            className="flex min-h-11 cursor-pointer items-center gap-2
              rounded-md border border-border px-2 text-sm font-semibold
              has-checked:border-primary has-checked:bg-ward-mint sm:px-3"
          >
            <input
              type="radio"
              name="source-type"
              checked={mode === value}
              onChange={() => {
                setMode(value);
                setSelectedFile(null);
                addSource.reset();
              }}
              className="accent-ward-teal"
            />
            {value === 'file' ? (
              <FileUp aria-hidden="true" className="size-4" />
            ) : (
              <NotebookPen aria-hidden="true" className="size-4" />
            )}
            {value === 'file' ? 'Upload a file' : 'Paste notes'}
          </label>
        ))}
      </fieldset>
      <form onSubmit={handleAddSource} className="grid gap-3">
        <label className={field}>
          {mode === 'file' ? 'Source title (optional)' : 'Source title'}
          <Input
            className="h-11 bg-card"
            name="title"
            maxLength={MAX_SOURCE_TITLE_LENGTH}
            required={mode === 'text'}
            defaultValue={replacement?.title}
            readOnly={addSource.isPending}
          />
        </label>
        {mode === 'file' ? (
          <FileUploadField
            file={selectedFile}
            isDisabled={addSource.isPending}
            onChange={(file) => {
              setSelectedFile(file);
              addSource.reset();
            }}
          />
        ) : (
          <label className={field}>
            Notes or learning objectives
            <Textarea
              className="min-h-28 bg-card"
              name="text"
              maxLength={MAX_NOTE_LENGTH}
              required
              rows={5}
            />
          </label>
        )}
        {addSource.isPending && progress !== null && (
          <div className="material-transfer">
            <p role="status" className="m-0 flex items-center gap-2 text-sm font-semibold">
              <LoaderCircle aria-hidden="true" className="size-4 motion-safe:animate-spin" />
              {progress === 100
                ? 'Upload complete. Processing your file…'
                : `Uploading your file… ${progress}%`}
            </p>
            <Progress aria-label="File upload progress" max={100} value={progress} />
            <p className="m-0 text-xs text-muted-foreground">
              {progress === 100
                ? 'Keep this page open while the source is prepared for your study set.'
                : 'Keep this page open. If interrupted, retry with the same file to resume.'}
            </p>
          </div>
        )}
        <ErrorMessage error={addSource.error} />
        <div className="flex flex-wrap gap-2">
          <Button
            className="min-h-11"
            disabled={addSource.isPending || (mode === 'file' && !selectedFile)}
          >
            {addSource.isPending
              ? 'Saving source…'
              : replacement
                ? 'Save replacement'
                : addSource.isError
                  ? mode === 'file' ? 'Retry upload' : 'Try again'
                  : 'Add source'}
          </Button>
          {replacement && (
            <Button
              type="button"
              variant="ghost"
              className="min-h-11"
              onClick={onFinished}
              disabled={addSource.isPending}
            >
              Cancel replacement
            </Button>
          )}
        </div>
      </form>
    </section>
  );
}

export function StudyMaterials({ detail }: { detail: ISetDetails }) {
  const [editorOpen, setEditorOpen] = useState(false);
  const [replacement, setReplacement] = useState<IStudySource | null>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);
  const add = useRef<HTMLButtonElement>(null);
  const hasSources = detail.study_sources.length > 0;

  function handleFinish() {
    const focusTarget = trigger.current;
    setEditorOpen(false);
    setReplacement(null);
    requestAnimationFrame(() => (focusTarget ?? add.current)?.focus());
    trigger.current = null;
  }

  return (
    <Card role="region" aria-labelledby="materials-heading" className="min-w-0 gap-4">
      <CardHeader className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 sm:px-6">
        <div className="flex items-center gap-2.5">
          <span className="grid size-9 place-items-center rounded-lg bg-ward-mint text-primary">
            <Layers3 aria-hidden="true" />
          </span>
          <h2 className="m-0 text-xl" id="materials-heading">
            Study materials
          </h2>
        </div>
        {hasSources && (
          <Button
            ref={add}
            variant="outline"
            className="min-h-11"
            aria-expanded={!replacement && editorOpen}
            onClick={() => {
              trigger.current = add.current;
              setReplacement(null);
              setEditorOpen(!editorOpen || Boolean(replacement));
            }}
          >
            <Plus aria-hidden="true" /> Add material
          </Button>
        )}
      </CardHeader>
      <CardContent className="grid gap-3 px-4 sm:px-6">
        {(editorOpen || !hasSources) && (
          <AddSource
            key={replacement?.id ?? 'new'}
            setId={detail.id}
            replacement={replacement}
            shouldFocus={editorOpen}
            onFinished={handleFinish}
          />
        )}
        <SourceList
          detail={detail}
          onReplace={(source, button) => {
            trigger.current = button;
            setReplacement(source);
            setEditorOpen(true);
          }}
        />
      </CardContent>
    </Card>
  );
}
