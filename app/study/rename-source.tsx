'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { Button } from '@/app/components/ui/button';
import { Input } from '@/app/components/ui/input';
import {
  MAX_SOURCE_TITLE_LENGTH, sourceRenameSchema, sourceTitleSchema, type IStudySource,
} from '@/lib/study-contract';
import { json, send } from './requests';
import { field, type ISetDetails } from './study-ui';

/** Update the display title of one source while keeping its file and citation links. */
export function RenameSource({ source, setId, onFinished }: {
  source: IStudySource;
  setId: string;
  onFinished: () => void;
}) {
  const [title, setTitle] = useState(source.title);
  const [validationMessage, setValidationMessage] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const client = useQueryClient();
  const detailKey = ['study-set', setId];
  const rename = useMutation({
    mutationFn: (title: string) => send(
      `/api/study-sets/${setId}`, sourceRenameSchema, json('PATCH', { id: source.id, title }),
    ),
    onSuccess: updated => {
      client.setQueryData<ISetDetails>(detailKey, current => current && {
        ...current,
        study_sources: current.study_sources.map(item => item.id === updated.id
          ? { ...item, title: updated.title } : item),
      });
      void client.invalidateQueries({ queryKey: detailKey });
      toast.success('Source renamed.');
      onFinished();
    },
  });
  const message = validationMessage || rename.error?.message;

  useEffect(() => {
    input.current?.focus();
    input.current?.select();
  }, []);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (rename.isPending) return;
    const parsed = sourceTitleSchema.safeParse(title);
    if (!parsed.success) {
      setValidationMessage('Enter a source title between 1 and 200 characters.');
      input.current?.focus();
      return;
    }
    rename.mutate(parsed.data);
  }

  return (
    <form id={`rename-source-${source.id}`} onSubmit={handleSubmit} noValidate
      className="ml-6 mt-1 grid gap-2 rounded-lg border border-border bg-background p-3"
      onKeyDown={event => {
        if (event.key === 'Escape' && !rename.isPending) {
          event.preventDefault();
          onFinished();
        }
      }}>
      <label className={field}>
        Source title
        <Input ref={input} value={title} name="title" required
          className="h-11 bg-card" maxLength={MAX_SOURCE_TITLE_LENGTH}
          aria-invalid={Boolean(validationMessage)}
          aria-describedby={message ? `rename-error-${source.id}` : undefined}
          readOnly={rename.isPending}
          onChange={event => {
            setTitle(event.target.value);
            setValidationMessage('');
            if (rename.isError) rename.reset();
          }} />
      </label>
      {message && (
        <p id={`rename-error-${source.id}`} role="alert"
          className="m-0 text-sm font-semibold text-destructive">{message}</p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button className="min-h-11" aria-disabled={rename.isPending}>
          {rename.isPending ? 'Saving title…' : 'Save title'}
        </Button>
        <Button type="button" variant="ghost" className="min-h-11" disabled={rename.isPending}
          onClick={onFinished}>Cancel rename</Button>
      </div>
    </form>
  );
}
