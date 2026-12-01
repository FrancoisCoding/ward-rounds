'use client';

import { z } from 'zod';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Highlighter, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { json, send } from '@/app/study/requests';

const highlightsSchema = z.array(z.object({
  questionId: z.string(),
  excerpt: z.string(),
}));

function highlighted(text: string, excerpts: string[]) {
  const ranges = excerpts.flatMap(excerpt => {
    const start = text.indexOf(excerpt);
    return start < 0 ? [] : [{ start, end: start + excerpt.length }];
  }).sort((left, right) => left.start - right.start);
  const merged: typeof ranges = [];
  for (const range of ranges) {
    const last = merged.at(-1);
    if (last && range.start <= last.end) last.end = Math.max(last.end, range.end);
    else merged.push(range);
  }
  let cursor = 0;
  return <>{merged.map(({ start, end }) => {
    const prefix = text.slice(cursor, start);
    cursor = end;
    return <span key={start}>{prefix}<mark className="rounded-sm bg-[#fae6a3] text-foreground">
      {text.slice(start, end)}
    </mark></span>;
  })}{text.slice(cursor)}</>;
}

export function RationaleHighlights({ quizId, questionId, text }: {
  quizId: string; questionId: string; text: string;
}) {
  const [open, setOpen] = useState(false);
  const [excerpt, setExcerpt] = useState('');
  const rationale = useRef<HTMLParagraphElement>(null);
  const client = useQueryClient();
  const key = ['quiz-highlights', quizId];
  const endpoint = '/api/quizzes/' + quizId + '/highlights';
  const query = useQuery({ queryKey: key, queryFn: () => send(endpoint, highlightsSchema),
    enabled: open });
  const save = useMutation({
    mutationFn: (input: { excerpt: string; remove: boolean }) =>
      send(endpoint, highlightsSchema, json('PATCH', { questionId, ...input })),
    onSuccess: (highlights, input) => {
      client.setQueryData(key, highlights);
      if (!input.remove) setExcerpt('');
    },
  });
  const excerpts = (query.data ?? []).filter(item => item.questionId === questionId)
    .map(item => item.excerpt);
  const selected = excerpt.trim();

  function handleSelection() {
    const selection = window.getSelection();
    if (!selection?.rangeCount) return;
    const range = selection.getRangeAt(0);
    if (!rationale.current?.contains(range.commonAncestorContainer)) return;
    const next = selection.toString().trim();
    if (next && next.length <= 500) {
      setExcerpt(next);
      setOpen(true);
    }
  }

  return (
    <div className="mb-3">
      <p ref={rationale} onPointerUp={handleSelection}>{highlighted(text, excerpts)}</p>
      <Button type="button" size="sm" variant="outline" className="min-h-11"
        aria-expanded={open} onClick={() => setOpen(value => !value)}>
        <Highlighter aria-hidden="true" /> Highlights
      </Button>
      {open && (
        <div className="mt-3 space-y-2 rounded-lg border border-border bg-card p-3">
          {query.isPending && <p role="status">Loading highlights…</p>}
          {(query.isError || save.isError) && (
            <p role="alert">{save.error?.message ?? query.error?.message}</p>
          )}
          {excerpts.length > 0 && <ul className="m-0 list-none p-0">
            {excerpts.map(value => <li key={value} className="flex items-center justify-between gap-2">
              <span>{value}</span>
              <Button aria-label={'Remove highlight: ' + value} type="button" variant="ghost"
                className="min-h-11 min-w-11" disabled={save.isPending}
                onClick={() => save.mutate({ excerpt: value, remove: true })}>
                <X aria-hidden="true" />
              </Button>
            </li>)}
          </ul>}
          <form className="grid gap-2" onSubmit={event => {
            event.preventDefault();
            if (selected && text.includes(selected) && excerpts.length < 5) {
              save.mutate({ excerpt: selected, remove: false });
            }
          }}>
            <label className="grid gap-1 text-sm font-semibold">
              Rationale excerpt
              <Input value={excerpt} maxLength={500} placeholder="Select or copy exact text"
                onChange={event => setExcerpt(event.target.value)} className="min-h-11" />
            </label>
            {excerpts.length === 5 && <p role="status">Five highlights saved for this question.</p>}
            <Button className="min-h-11 justify-self-start"
              disabled={!selected || !text.includes(selected) || save.isPending
                || excerpts.length === 5}>Save highlight</Button>
          </form>
        </div>
      )}
    </div>
  );
}
