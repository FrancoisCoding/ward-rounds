import type { FormEvent } from 'react';
import { Button } from '@/app/components/ui/button';
import { Input } from '@/app/components/ui/input';

interface IPublicationFormProps {
  displayName: string;
  hasSharingPermission: boolean;
  hasRemovedIdentifiers: boolean;
  isSaving: boolean;
  isOnHold?: boolean;
  needsPublish: boolean;
  isPublic: boolean;
  error: string;
  onPublish: (event: FormEvent<HTMLFormElement>) => void;
  onDisplayNameChange: (value: string) => void;
  onSharingPermissionChange: (value: boolean) => void;
  onRemovedIdentifiersChange: (value: boolean) => void;
  onWithdraw: () => void;
}

/** Present sharing confirmations without owning permissions, request state, or visibility writes. */
export function PublicationForm({
  displayName,
  hasSharingPermission,
  hasRemovedIdentifiers,
  isSaving,
  isOnHold,
  needsPublish,
  isPublic,
  error,
  onPublish,
  onDisplayNameChange,
  onSharingPermissionChange,
  onRemovedIdentifiersChange,
  onWithdraw,
}: IPublicationFormProps) {
  return (
    <form
      className="mt-4 grid gap-3 rounded-lg border border-ward-line bg-card p-3 sm:p-5"
      aria-labelledby="publication-controls-heading"
      onSubmit={onPublish}
    >
      <h2 id="publication-controls-heading" className="m-0 text-2xl">
        Sharing controls
      </h2>
      {isOnHold && (
        <p role="status" className="m-0 text-sm">
          Publishing is paused while this quiz is on moderation hold.
        </p>
      )}
      <fieldset disabled={isSaving} className="m-0 grid min-w-0 gap-2 border-0 p-0">
        <label className="grid max-w-sm gap-1 font-semibold">
          <span>Public display name</span>
          <Input
            value={displayName}
            onChange={(event) => onDisplayNameChange(event.target.value)}
            className="min-h-11"
            maxLength={60}
            required
            autoComplete="off"
          />
        </label>
        <label className="flex min-h-11 items-center gap-3">
          <input
            type="checkbox"
            className="size-5 shrink-0 accent-primary"
            checked={hasSharingPermission}
            onChange={(event) => onSharingPermissionChange(event.target.checked)}
          />
          <span>I have permission to share this material.</span>
        </label>
        <label className="flex min-h-11 items-center gap-3">
          <input
            type="checkbox"
            className="size-5 shrink-0 accent-primary"
            checked={hasRemovedIdentifiers}
            onChange={(event) => onRemovedIdentifiersChange(event.target.checked)}
          />
          <span>I removed information that could identify a patient.</span>
        </label>
      </fieldset>
      {error && (
        <p role="alert" className="m-0 text-sm text-destructive">
          {error}
        </p>
      )}
      {isSaving && (
        <p role="status" className="m-0 text-sm">
          Updating visibility…
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button
          className="min-h-11"
          type="submit"
          disabled={
            isSaving ||
            isOnHold ||
            !needsPublish ||
            !displayName.trim() ||
            !hasSharingPermission ||
            !hasRemovedIdentifiers
          }
        >
          {isPublic ? 'Publish update' : 'Publish quiz'}
        </Button>
        {isPublic && (
          <Button
            type="button"
            variant="outline"
            className="min-h-11"
            disabled={isSaving}
            onClick={onWithdraw}
          >
            Make private
          </Button>
        )}
      </div>
    </form>
  );
}
