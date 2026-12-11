'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { PublicationForm } from './publication-form';
import { json, send } from '@/app/study/requests';
import {
  quizPublicationActionSchema,
  quizPublicationResultSchema,
  type TQuizPublicationAction,
  type TQuizPublicationStatus,
} from '@/lib/quiz-publication';

interface IPublicationControlsProps {
  endpoint: string;
  revision: number;
  author?: string;
  isOnHold?: boolean;
  publication: TQuizPublicationStatus | null;
}

/** Require both owner confirmations before submitting the exact revision they reviewed. */
export function PublicationControls({
  endpoint,
  revision,
  publication,
  author,
  isOnHold,
}: IPublicationControlsProps) {
  const router = useRouter();
  const [displayName, setDisplayName] = useState(author ?? publication?.displayName ?? '');
  const [hasSharingPermission, setSharingPermission] = useState(false);
  const [hasRemovedIdentifiers, setRemovedIdentifiers] = useState(false);
  const [isSaving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const needsPublish =
    !publication ||
    publication.privateRevision !== revision ||
    displayName.trim() !== publication.displayName;

  async function changeVisibility(action: TQuizPublicationAction) {
    setSaving(true);
    setError('');
    try {
      const result = await send(endpoint, quizPublicationResultSchema, json('PATCH', action));
      toast.success(result.publication ? 'Quiz published.' : 'Quiz is private.', {
        position: 'top-center',
        closeButton: true,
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
      action: 'publish',
      publicationId: publication?.id ?? null,
      revision,
      displayName,
      hasSharingPermission,
      hasRemovedIdentifiers,
    });
    if (!action.success) {
      setError('Use a display name without an email address or link and confirm both checks.');
      return;
    }
    void changeVisibility(action.data);
  }

  return (
    <PublicationForm
      displayName={displayName}
      hasSharingPermission={hasSharingPermission}
      hasRemovedIdentifiers={hasRemovedIdentifiers}
      isSaving={isSaving}
      isOnHold={isOnHold}
      needsPublish={needsPublish}
      isPublic={Boolean(publication)}
      error={error}
      onPublish={handlePublish}
      onDisplayNameChange={setDisplayName}
      onSharingPermissionChange={setSharingPermission}
      onRemovedIdentifiersChange={setRemovedIdentifiers}
      onWithdraw={() => {
        if (publication)
          void changeVisibility({ action: 'withdraw', publicationId: publication.id });
      }}
    />
  );
}
