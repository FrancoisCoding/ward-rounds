'use client';

import { FileText, Upload, X } from 'lucide-react';
import { useRef, useState, type DragEvent } from 'react';
import { Button } from '@/app/components/ui/button';
import { MAX_SOURCE_BYTES, SUPPORTED_FILES, sourceMimeType } from '@/lib/study-contract';

interface IFileUploadFieldProps {
  file: File | null;
  isDisabled: boolean;
  onChange: (file: File | null) => void;
}

/** Keep native file browsing and local drop events on top of the existing upload pipeline. */
export function FileUploadField({ file, isDisabled, onChange }: IFileUploadFieldProps) {
  const [isDragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);

  const sizeFormat = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 });
  const sizeLabel = !file
    ? null
    : file.size < 1_000
      ? file.size + ' B'
      : file.size < 1_000_000
        ? sizeFormat.format(file.size / 1_000) + ' KB'
        : sizeFormat.format(file.size / 1_000_000) + ' MB';

  function handleFiles(files: File[]) {
    if (isDisabled) return;
    const candidate = files[0];
    const message =
      files.length > 1
        ? 'Choose one file at a time.'
        : !candidate
          ? null
          : candidate.size > MAX_SOURCE_BYTES
            ? 'Choose a file up to 50 MB.'
            : candidate.size === 0
              ? 'This file is empty. Choose a file with study material.'
              : !sourceMimeType(candidate.name)
                ? 'Choose a PPTX, PDF, JPG, PNG, WebP, or TXT file.'
                : null;
    if (message && input.current) input.current.value = '';
    setError(message);
    onChange(message ? null : (candidate ?? null));
  }
  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragging(false);
    if (!isDisabled) {
      if (input.current) input.current.value = '';
      handleFiles(Array.from(event.dataTransfer.files));
    }
  }
  function handleRemove() {
    onChange(null);
    setError(null);
    if (input.current) {
      input.current.value = '';
      input.current.focus();
    }
  }
  return (
    <div className="grid gap-3">
      <div
        className="material-dropzone"
        data-dragging={isDragging}
        data-disabled={isDisabled}
        role="group"
        aria-label="Upload study material"
        onDragEnter={(event) => {
          event.preventDefault();
          if (!isDisabled && event.dataTransfer.types.includes('Files')) setDragging(true);
        }}
        onDragOver={(event) => {
          event.preventDefault();
          event.dataTransfer.dropEffect = isDisabled ? 'none' : 'copy';
        }}
        onDragLeave={(event) => {
          if (
            !(
              event.relatedTarget instanceof Node &&
              event.currentTarget.contains(event.relatedTarget)
            )
          ) {
            setDragging(false);
          }
        }}
        onDrop={handleDrop}
      >
        <Upload aria-hidden="true" className="size-7 text-primary" />
        <div>
          <p className="m-0 font-semibold">
            {isDragging ? 'Drop your study material here' : 'Bring your lecture into practice'}
          </p>
          <p className="mb-0 mt-1 text-sm text-muted-foreground">
            Drop one file here, or browse your device.
          </p>
        </div>
        <label className="material-browse">
          <input
            ref={input}
            type="file"
            name="file"
            accept={SUPPORTED_FILES}
            required={!file}
            disabled={isDisabled}
            className="sr-only"
            aria-label="Study material file"
            aria-describedby={error ? 'file-types file-error' : 'file-types'}
            aria-invalid={Boolean(error)}
            onChange={(event) => handleFiles(Array.from(event.target.files ?? []))}
          />
          Choose file
        </label>
        <p id="file-types" className="m-0 text-xs text-muted-foreground">
          PPTX, PDF, JPG, PNG, WebP, or TXT. Up to 50 MB per file.
        </p>
      </div>
      {file && (
        <div className="material-chosen" role="status">
          <FileText aria-hidden="true" className="size-5 shrink-0 text-primary" />
          <div className="min-w-0 flex-1">
            <p className="m-0 break-words text-sm font-semibold">{file.name}</p>
            <p className="m-0 text-xs text-muted-foreground">{sizeLabel} · Selected file</p>
          </div>
          <Button
            variant="ghost"
            size="icon"
            className="size-11 shrink-0"
            type="button"
            disabled={isDisabled}
            onClick={handleRemove}
            aria-label="Remove selected file"
          >
            <X aria-hidden="true" />
          </Button>
        </div>
      )}
      {error && (
        <p id="file-error" role="alert" className="m-0 text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
