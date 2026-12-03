'use client';

import { useMutation } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { z } from 'zod';
import { toast } from 'sonner';
import { Button } from '@/app/components/ui/button';
import { Card, CardContent } from '@/app/components/ui/card';
import { Input } from '@/app/components/ui/input';
import { Textarea } from '@/app/components/ui/textarea';
import QuizCitations from '@/app/components/quiz-citations';
import { json, send } from '@/app/study/requests';
import type { TVocabularyNote, TActivityAction } from '@/lib/study-activities';
import type { TActivityDetail } from '@/lib/study-activity-views';

function NoteEditor({
  note,
  detail,
  endpoint,
  onSaved,
}: {
  note: TVocabularyNote;
  detail: TActivityDetail;
  endpoint: string;
  onSaved: () => void;
}) {
  const [draft, setDraft] = useState(note);
  const [isConfirmingDelete, setConfirmingDelete] = useState(false);
  const mutation = useMutation({
    mutationFn: (action: TActivityAction) =>
      send(endpoint, z.object({ saved: z.boolean() }), json('POST', action)),
    onSuccess: () => {
      toast.success('Vocabulary updated.');
      onSaved();
    },
  });
  function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    mutation.mutate({ action: 'note', note: draft, revision: detail.revision });
  }
  return (
    <Card>
      <CardContent className="grid gap-3 pt-4">
        <h3 className="m-0 wrap-anywhere text-lg">{note.term}</h3>
        <p className="m-0 whitespace-pre-wrap">{note.definition}</p>
        {note.tags.length > 0 && (
          <p className="m-0 text-xs text-muted-foreground">{note.tags.join(' · ')}</p>
        )}
        <details>
          <summary className="min-h-11 cursor-pointer font-semibold">Edit note and cards</summary>
          <form aria-label={'Edit ' + note.term} onSubmit={handleSave} className="mt-3 grid gap-3">
            <label className="grid gap-1 text-sm font-semibold">
              Term
              <Input
                value={draft.term}
                maxLength={180}
                required
                onChange={(event) => setDraft({ ...draft, term: event.target.value })}
              />
            </label>
            <label className="grid gap-1 text-sm font-semibold">
              Definition
              <Textarea
                value={draft.definition}
                maxLength={1600}
                required
                rows={3}
                onChange={(event) => setDraft({ ...draft, definition: event.target.value })}
              />
            </label>
            <label className="grid gap-1 text-sm font-semibold">
              Context
              <Textarea
                value={draft.context}
                maxLength={1600}
                rows={2}
                onChange={(event) => setDraft({ ...draft, context: event.target.value })}
              />
            </label>
            <label className="grid gap-1 text-sm font-semibold">
              Cloze prompt
              <Textarea
                value={draft.cloze}
                maxLength={1600}
                rows={2}
                onChange={(event) => setDraft({ ...draft, cloze: event.target.value })}
              />
            </label>
            <p className="m-0 text-xs text-muted-foreground">
              Use exactly one {'{{answer}}'} marker to hide the term. Correcting tested content
              resets its cards to new; tag edits keep schedules.
            </p>
            <label className="grid gap-1 text-sm font-semibold">
              Tags, separated by commas
              <Input
                value={draft.tags.join(', ')}
                onChange={(event) =>
                  setDraft({
                    ...draft,
                    tags: event.target.value.split(',').map((tag) => tag.trim()),
                  })
                }
              />
            </label>
            <Button className="min-h-11 justify-self-start" disabled={mutation.isPending}>
              Save note
            </Button>
          </form>
          <ul className="m-0 mt-3 list-none space-y-2 p-0" aria-label="Card variants">
            {detail.cards
              .filter((card) => card.note_id === note.id)
              .map((card) => (
                <li
                  key={card.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-muted p-2"
                >
                  <span className="text-sm capitalize">
                    {card.kind} · {card.is_suspended ? 'Suspended' : 'Active'}
                  </span>
                  <Button
                    variant="outline"
                    disabled={mutation.isPending}
                    onClick={() =>
                      mutation.mutate({
                        action: 'suspend',
                        cardId: card.id,
                        isSuspended: !card.is_suspended,
                      })
                    }
                  >
                    {card.is_suspended ? 'Resume card' : 'Suspend card'}
                  </Button>
                </li>
              ))}
          </ul>
          <Button variant="ghost" className="mt-2" onClick={() => setConfirmingDelete(true)}>
            Delete note
          </Button>
          {isConfirmingDelete && (
            <div className="rounded-md border border-border p-3">
              <p>Delete this note, its cards, and their review history?</p>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="destructive"
                  disabled={mutation.isPending}
                  onClick={() =>
                    mutation.mutate({
                      action: 'delete_note',
                      noteId: note.id,
                      revision: detail.revision,
                    })
                  }
                >
                  Confirm delete note
                </Button>
                <Button variant="outline" onClick={() => setConfirmingDelete(false)}>
                  Keep note
                </Button>
              </div>
            </div>
          )}
          {mutation.error && <p role="alert">{mutation.error.message}</p>}
        </details>
        <details>
          <summary className="min-h-11 cursor-pointer text-sm font-semibold">
            Source references
          </summary>
          <QuizCitations citations={note.references} />
        </details>
      </CardContent>
    </Card>
  );
}

/** Browse private vocabulary concepts without changing their review schedules. */
export function VocabularyNotes({
  detail,
  endpoint,
  search,
  onSearch,
  onPage,
  onSaved,
}: {
  detail: TActivityDetail;
  endpoint: string;
  search: string;
  onSearch: (value: string) => void;
  onPage: (page: number) => void;
  onSaved: () => void;
}) {
  const [draftSearch, setDraftSearch] = useState(search);
  return (
    <section className="grid gap-3" aria-label="Vocabulary notes">
      <h2 className="mb-0 text-2xl">Browse your notes</h2>
      <form
        className="flex flex-wrap items-end gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          onSearch(draftSearch);
        }}
      >
        <label className="grid min-w-0 flex-1 gap-1 text-sm font-semibold">
          Search terms or tags
          <Input
            value={draftSearch}
            maxLength={120}
            onChange={(event) => setDraftSearch(event.target.value)}
          />
        </label>
        <Button variant="outline" className="min-h-11">
          Search vocabulary
        </Button>
      </form>
      <p role="status" className="m-0 text-sm text-muted-foreground">
        {detail.notes.total} {detail.notes.total === 1 ? 'note' : 'notes'} found
      </p>
      {detail.notes.items.map((note) => (
        <NoteEditor
          key={note.id + ':' + detail.revision}
          note={note}
          detail={detail}
          endpoint={endpoint}
          onSaved={onSaved}
        />
      ))}
      {!detail.notes.items.length && <p>No vocabulary matches these filters.</p>}
      <nav className="flex gap-2" aria-label="Vocabulary pages">
        {detail.notes.page > 1 && (
          <Button variant="outline" onClick={() => onPage(detail.notes.page - 1)}>
            Previous notes
          </Button>
        )}
        {detail.notes.page * 20 < detail.notes.total && (
          <Button variant="outline" onClick={() => onPage(detail.notes.page + 1)}>
            More notes
          </Button>
        )}
      </nav>
    </section>
  );
}
