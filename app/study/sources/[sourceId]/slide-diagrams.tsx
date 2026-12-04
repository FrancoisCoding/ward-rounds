'use client';

import Image from 'next/image';
import { useEffect, useRef, useState } from 'react';
import { Skeleton } from '@/app/components/ui/skeleton';
import { Button } from '@/app/components/ui/button';
import { responseErrorMessage } from '@/app/study/requests';

type TDiagramResult = { url: string } | { error: string; canRetry: boolean } | null;

export function SlideDiagrams({ sourceId, position, initiallyOpen }: {
  sourceId: string; position: number; initiallyOpen: boolean;
}) {
  const [isOpen, setOpen] = useState(initiallyOpen);
  const [index, setIndex] = useState(0);
  const [imageCount, setImageCount] = useState(0);
  const [requestVersion, setRequestVersion] = useState(0);
  const [result, setResult] = useState<TDiagramResult>(null);
  const status = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const controller = new AbortController();
    let objectUrl: string | undefined;
    void (async () => {
      const endpoint = '/api/study-sources/' + sourceId + '/diagram?position=' + position
        + '&index=' + index;
      const response = await fetch(endpoint, { signal: controller.signal });
      if (!response.ok) {
        const error = await responseErrorMessage(response, 'Could not open a slide diagram.');
        if (!controller.signal.aborted) setResult({ error, canRetry: response.status >= 500 });
        return;
      }
      const count = Number(response.headers.get('X-Diagram-Count'));
      if (!Number.isInteger(count) || count <= index) {
        throw new Error('Could not read the slide image count.');
      }
      const blob = await response.blob();
      if (controller.signal.aborted) return;
      objectUrl = URL.createObjectURL(blob);
      setImageCount(count);
      setResult({ url: objectUrl });
    })().catch(failure => {
      if (!controller.signal.aborted) {
        setResult({
          error: failure instanceof Error ? failure.message : 'Could not open a slide diagram.',
          canRetry: true,
        });
      }
    });
    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [sourceId, position, index, isOpen, requestVersion]);

  const canGoBack = index > 0;
  const canGoForward = index + 1 < imageCount;

  function changeIndex(next: number) {
    setResult(null);
    setIndex(next);
  }

  return (
    <section>
      <Button type="button" variant="outline" className="min-h-11" aria-expanded={isOpen}
        onClick={() => { changeIndex(0); setOpen(value => !value); }}>
        {isOpen ? 'Hide slide images' : 'Show slide images'}
      </Button>
      {isOpen && (
        <div className="mt-3 grid gap-2">
          <p role="status" aria-atomic="true" tabIndex={-1} ref={status}
            className="m-0 text-sm text-muted-foreground">
            {!result ? 'Loading image…' : 'error' in result ? result.error
              : 'Image ' + (index + 1) + ' of ' + imageCount + '. Open it to inspect at full size.'}
          </p>
          {!result && <Skeleton aria-hidden="true" className="h-64 w-full rounded-lg" />}
          {result && 'error' in result && result.canRetry && (
            <Button type="button" variant="outline" className="min-h-11 justify-self-start"
              onClick={() => {
                status.current?.focus();
                setResult(null);
                setRequestVersion(version => version + 1);
              }}>
              Try image again
            </Button>
          )}
          {result && 'url' in result && (
            <a href={result.url} target="_blank" rel="noreferrer"
              aria-label="Open slide image at full size">
              <Image src={result.url} unoptimized width={1000} height={750}
                className="h-auto max-h-[65vh] w-full rounded-lg object-contain"
                alt={'Image ' + (index + 1) + ' from slide ' + position} />
            </a>
          )}
          {imageCount > 1 && (
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" type="button" className="min-h-11 aria-disabled:opacity-50"
                aria-disabled={!canGoBack}
                onClick={() => { if (canGoBack) changeIndex(index - 1); }}>
                Previous image
              </Button>
              <Button variant="outline" type="button" className="min-h-11 aria-disabled:opacity-50"
                aria-disabled={!canGoForward}
                onClick={() => { if (canGoForward) changeIndex(index + 1); }}>
                Next image
              </Button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
