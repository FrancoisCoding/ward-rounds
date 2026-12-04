'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { Button } from '@/app/components/ui/button';
import { Input } from '@/app/components/ui/input';
import { json, send } from '@/app/study/requests';
import { quizPublicationActionSchema, quizPublicationResultSchema,
  type TQuizPublicationAction, type TQuizPublicationStatus } from '@/lib/quiz-publication';

interface IPublicationControlsProps {
  endpoint: string;
  revision: number;
  author?: string;
  isOnHold?: boolean;
  publication: TQuizPublicationStatus | null;
}

/** Require both owner confirmations before submitting the exact revision they reviewed. */
export function PublicationControls({
  endpoint, revision, publication, author, isOnHold,
}: IPublicationControlsProps) {
  const router = useRouter();
  const [displayName, setDisplayName] = useState(author ?? publication?.displayName ?? '');
  const [hasSharingPermission, setSharingPermission] = useState(false);
  const [hasRemovedIdentifiers, setRemovedIdentifiers] = useState(false);
  const [isSaving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const needsPublish = !publication || publication.privateRevision !== revision
    || displayName.trim() !== publication.displayName;

  async function changeVisibility(action: TQuizPublicationAction) {
    setSaving(true);
    setError('');
    try {
      const result = await send(endpoint, quizPublicationResultSchema, json('PATCH', action));
      toast.success(result.publication ? 'Quiz published.' : 'Quiz is private.', {
        position: 'top-center', closeButton: true,
      });
      router.refresh();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Could not update visibility.');
      setSaving(false);
    }
  }

  function handlePublish(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSaving || !needsPublish || isOnHold) return;
    const action = quizPublicationActionSchema.safeParse({
      action: 'publish', publicationId: publication?.id ?? null, revision,
      displayName, hasSharingPermission, hasRemovedIdentifiers,
    });
    if (!action.success) {
      setError('Use a display name without an email address or link and confirm both checks.');
      return;
    }
    void changeVisibility(action.data);
  }

  return (
    <form className="mt-4 grid gap-3 rounded-lg border border-ward-line bg-card p-3 sm:p-5"
      aria-labelledby="publication-controls-heading" onSubmit={handlePublish}>
      <h2 id="publication-controls-heading" className="m-0 text-2xl">Sharing controls</h2>
      {isOnHold && <p role="status" className="m-0 text-sm">
        Publishing is paused while this quiz is on moderation hold.
      </p>}
      <fieldset disabled={isSaving} className="m-0 grid min-w-0 gap-2 border-0 p-0">
        <label className="grid max-w-sm gap-1 font-semibold">
          Public display name
          <Input value={displayName} onChange={event => setDisplayName(event.target.value)}
            className="min-h-11" maxLength={60} required autoComplete="off" />
        </label>
        <label className="flex min-h-11 items-center gap-3">
          <input type="checkbox" className="size-5 shrink-0 accent-primary"
            checked={hasSharingPermission}
            onChange={event => setSharingPermission(event.target.checked)} />
          I have permission to share this material.
        </label>
        <label className="flex min-h-11 items-center gap-3">
          <input type="checkbox" className="size-5 shrink-0 accent-primary"
            checked={hasRemovedIdentifiers}
            onChange={event => setRemovedIdentifiers(event.target.checked)} />
          I removed information that could identify a patient.
        </label>
      </fieldset>
      {error && (
        <p role="alert" className="m-0 text-sm text-destructive">{error}</p>
      )}
      {isSaving && <p role="status" className="m-0 text-sm">Updating visibility…</p>}
      <div className="flex flex-wrap gap-2">
        <Button className="min-h-11" type="submit" disabled={isSaving || isOnHold || !needsPublish
          || !displayName.trim() || !hasSharingPermission || !hasRemovedIdentifiers}>
          {publication ? 'Publish update' : 'Publish quiz'}
        </Button>
        {publication && (
          <Button type="button" variant="outline" className="min-h-11" disabled={isSaving}
            onClick={() => void changeVisibility({
              action: 'withdraw', publicationId: publication.id,
            })}>
            Make private
          </Button>
        )}
      </div>
    </form>
  );
}
