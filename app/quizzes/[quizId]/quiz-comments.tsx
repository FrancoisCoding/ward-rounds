'use client';

import { ContentLoading } from '@/app/components/content-loading';

import Link from 'next/link';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { z } from 'zod';
import { ReportContent } from '@/app/components/report-content';
import { Button } from '@/app/components/ui/button';
import { Input } from '@/app/components/ui/input';
import { Textarea } from '@/app/components/ui/textarea';
import { json, send } from '@/app/study/requests';
import { quizCommentInputSchema, quizCommentsSchema,
  type TQuizComment, type TQuizCommentInput, type TQuizComments } from '@/lib/quiz-comments';

interface ICommentFormProps {
  comment?: TQuizComment;
  isBusy: boolean;
  canSubmit?: boolean;
  onSave: (input: TQuizCommentInput) => Promise<boolean>;
  onCancel?: () => void;
}

function CommentForm({ comment, isBusy, canSubmit = true, onSave, onCancel }: ICommentFormProps) {
  const [body, setBody] = useState(comment?.body ?? '');
  const [displayName, setDisplayName] = useState(comment?.displayName ?? '');
  const [id, setId] = useState(comment?.id ?? '');
  const [error, setError] = useState('');
  const bodyId = useId();
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { if (comment) bodyRef.current?.focus(); }, [comment]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isBusy || !canSubmit) return;
    const nextId = id || crypto.randomUUID();
    setId(nextId);
    const input = quizCommentInputSchema.safeParse(comment
      ? { action: 'edit', id: nextId, version: comment.version, body, displayName }
      : { action: 'create', id: nextId, body, displayName });
    if (!input.success) {
      setError('Enter a comment and a display name without an email or link.');
      return;
    }
    setError('');
    if (await onSave(input.data)) {
      if (comment) onCancel?.();
      else { setBody(''); setId(''); }
    }
  }

  return (
    <form aria-label={comment ? 'Edit comment' : 'Post a comment'} onSubmit={handleSubmit}
      className="my-3 grid gap-3 rounded-lg border border-ward-line bg-card p-3">
      <fieldset disabled={isBusy} className="m-0 grid min-w-0 gap-3 border-0 p-0">
        <label className="grid gap-1 text-sm font-semibold">
          Display name
          <Input maxLength={60} required value={displayName} className="min-h-11"
            onChange={event => setDisplayName(event.target.value)} autoComplete="off" />
        </label>
        <div className="grid gap-1 text-sm">
          <label htmlFor={bodyId} className="font-semibold">Comment</label>
          <Textarea id={bodyId} ref={bodyRef} required maxLength={2000} rows={3} value={body}
            onChange={event => setBody(event.target.value)} />
        </div>
      </fieldset>
      {error && <p role="alert" className="m-0 text-sm text-destructive">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <Button className="min-h-11" disabled={isBusy || !canSubmit || !body.trim() || !displayName.trim()}>
          {isBusy ? 'Saving…' : comment ? 'Save comment' : 'Post comment'}
        </Button>
        {comment && <Button type="button" variant="outline" className="min-h-11"
          disabled={isBusy} onClick={onCancel}>Cancel edit</Button>}
      </div>
    </form>
  );
}

/** Display a paginated discussion with author controls and creator discussion settings. */
export function QuizComments({ quizId }: { quizId: string }) {
  const [data, setData] = useState<TQuizComments | null>(null);
  const [cursor, setCursor] = useState<TQuizComments['nextCursor']>(null);
  const [refresh, setRefresh] = useState(0);
  const [isLoading, setLoading] = useState(true);
  const [isSaving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const shouldFocusHeading = useRef(false);
  const editRef = useRef<HTMLButtonElement | null>(null);
  const endpoint = `/api/public-quizzes/${quizId}/comments`;

  useEffect(() => {
    let active = true;
    setLoading(true);
    const query = cursor ? '?' + new URLSearchParams({
      before: cursor.createdAt, id: cursor.id,
    }).toString() : '';
    send(endpoint + query, quizCommentsSchema).then(result => {
      if (active) {
        setData(result); setError(''); setLoading(false);
        if (shouldFocusHeading.current) {
          shouldFocusHeading.current = false;
          requestAnimationFrame(() => headingRef.current?.focus());
        }
      }
    }).catch(failure => {
      if (active) {
        setError(failure instanceof Error ? failure.message : 'Could not load comments.');
        setLoading(false);
      }
    });
    return () => { active = false; };
  }, [endpoint, cursor, refresh]);

  async function handleSave(input: TQuizCommentInput) {
    if (isSaving) return false;
    setSaving(true);
    setError('');
    try {
      await send(endpoint, z.object({ saved: z.literal(true) }), json('POST', input));
      if (input.action === 'create') setCursor(null);
      if (input.action === 'delete' || input.action === 'edit') shouldFocusHeading.current = true;
      setDeletingId(null);
      setRefresh(value => value + 1);
      const message = input.action === 'delete' ? 'Comment deleted.'
        : input.action === 'open' ? 'Comments opened.'
          : input.action === 'close' ? 'Comments closed.' : 'Comment saved.';
      toast.success(message, { position: 'top-center', closeButton: true });
      return true;
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Could not save your comment.');
      return false;
    } finally {
      setSaving(false);
    }
  }

  function closeEditor() {
    setEditingId(null);
    requestAnimationFrame(() => editRef.current?.focus());
  }
  const isBusy = isSaving || isLoading;
  const isUnavailable = error === 'This quiz is no longer public.'
    || error === 'Quiz or comment is unavailable.';

  return (
    <section aria-labelledby="quiz-comments-heading" className="mt-6 border-t border-ward-line pt-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 ref={headingRef} tabIndex={-1} id="quiz-comments-heading" className="m-0 text-2xl">Discussion</h2>
        {data?.canManage && !isUnavailable && (
          <Button type="button" variant="outline" className="min-h-11" disabled={isBusy || editingId !== null}
            onClick={() => void handleSave({ action: data.enabled ? 'close' : 'open' })}>
            {data.enabled ? 'Close comments' : 'Reopen comments'}
          </Button>
        )}
      </div>
      {error && <div className="my-3 flex flex-wrap items-center gap-2">
        <p role="alert" className="m-0 text-sm text-destructive">{error}</p>
        <Button type="button" variant="ghost" className="min-h-11" disabled={isBusy}
          onClick={() => setRefresh(value => value + 1)}>Reload comments</Button>
      </div>}
      {isLoading && <ContentLoading label="Loading discussion" layout="list" isCompact className="mt-3" />}
      {data && !isUnavailable && (
        <>
          {!data.enabled && <p className="mt-3 text-sm text-ward-muted">Comments are closed.</p>}
          {data.canPost && <CommentForm isBusy={isBusy} onSave={handleSave} />}
          {!data.isSignedIn && data.enabled && (
            <p className="mt-3"><Link href="/study" className="toplink">Sign in to comment</Link></p>
          )}
          {!data.items.length && !isLoading && <p className="mt-3 text-ward-muted">No comments yet.</p>}
          <ol aria-label="Quiz comments" className="my-3 grid list-none gap-3 p-0">
            {data.items.map(comment => (
              <li key={comment.id} className="min-w-0 rounded-lg border border-ward-line bg-card p-3">
                <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                  <strong className="wrap-anywhere">{comment.displayName}</strong>
                  <span className="text-xs text-ward-muted">
                    <time dateTime={comment.createdAt}>
                      {new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'UTC' })
                        .format(new Date(comment.createdAt))}
                    </time>
                    {' · '}Revision {comment.publicationRevision}{comment.isEdited && ' · Edited'}
                  </span>
                </div>
                <p className="mb-0 mt-2 wrap-anywhere whitespace-pre-wrap">{comment.body}</p>
                <ReportContent quizId={quizId} commentId={comment.id} />
                {comment.canEdit && <div className="mt-2 flex flex-wrap gap-2">
                  {data.enabled && <Button type="button" variant="ghost" className="min-h-11"
                    disabled={isBusy || editingId !== null} onClick={event => {
                      editRef.current = event.currentTarget;
                      setEditingId(comment.id);
                    }}>Edit comment</Button>}
                  <Button type="button" variant="ghost" className="min-h-11 text-destructive"
                    disabled={isBusy || editingId !== null}
                    onClick={() => setDeletingId(comment.id)}>Delete comment</Button>
                </div>}
                {editingId === comment.id && (
                  <CommentForm key={comment.id} comment={comment} isBusy={isBusy} canSubmit={data.enabled}
                    onSave={handleSave} onCancel={closeEditor} />
                )}
                {deletingId === comment.id && (
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <p className="m-0 text-sm">Delete this comment?</p>
                    <Button type="button" variant="destructive" className="min-h-11" disabled={isBusy}
                      onClick={() => void handleSave({
                        action: 'delete', id: comment.id, version: comment.version,
                      })}>Confirm delete</Button>
                    <Button type="button" variant="outline" className="min-h-11" disabled={isBusy}
                      onClick={() => setDeletingId(null)}>Keep comment</Button>
                  </div>
                )}
              </li>
            ))}
          </ol>
          <nav aria-label="Comment pages" className="flex flex-wrap gap-2">
            {cursor && <Button type="button" variant="outline" className="min-h-11"
              disabled={isBusy || editingId !== null} onClick={() => {
                shouldFocusHeading.current = true;
                setEditingId(null); setCursor(null);
              }}>Newest comments</Button>}
            {data.nextCursor && <Button type="button" variant="outline" className="min-h-11"
              disabled={isBusy || editingId !== null} onClick={() => {
                shouldFocusHeading.current = true;
                setDeletingId(null); setCursor(data.nextCursor);
              }}>Older comments</Button>}
          </nav>
        </>
      )}
    </section>
  );
}
