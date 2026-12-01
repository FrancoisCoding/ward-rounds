'use client';

import Image from 'next/image';
import { useEffect, useState } from 'react';
import { Button } from '@/app/components/ui/button';

export function SlideDiagrams({ sourceId, position, initiallyOpen }: {
  sourceId: string; position: number; initiallyOpen: boolean;
}) {
  const [isOpen, setOpen] = useState(initiallyOpen);
  const [index, setIndex] = useState(0);
  const [image, setImage] = useState<{ url: string; count: number; index: number } | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!isOpen) return;
    const controller = new AbortController();
    let objectUrl: string | undefined;
    void (async () => {
      const endpoint = '/api/study-sources/' + sourceId + '/diagram?position=' + position
        + '&index=' + index;
      const response = await fetch(endpoint, { signal: controller.signal });
      if (!response.ok) {
        const result = await response.json().catch(() => null);
        throw new Error(result?.error ?? 'Could not open a slide diagram.');
      }
      const blob = await response.blob();
      if (controller.signal.aborted) return;
      objectUrl = URL.createObjectURL(blob);
      setImage({ url: objectUrl, count: Number(response.headers.get('X-Diagram-Count')), index });
    })().catch((failure: Error) => {
      if (!controller.signal.aborted) setError(failure.message);
    });
    return () => { controller.abort(); if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [sourceId, position, index, isOpen]);

  function changeIndex(next: number) {
    setImage(null);
    setError('');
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
          {error ? <p role="status">{error}</p> : !image ? <p role="status">Loading image…</p>
            : <>
              <a href={image.url} target="_blank" rel="noreferrer"
                aria-label="Open slide image at full size">
                <Image src={image.url} unoptimized width={1000} height={750}
                  className="h-auto max-h-[65vh] w-full rounded-lg object-contain"
                  alt={'Image ' + (image.index + 1) + ' from slide ' + position} />
              </a>
              <p className="m-0 text-sm text-muted-foreground">
                Image {image.index + 1} of {image.count}. Open it to inspect at full size.
              </p>
              {image.count > 1 && <div className="flex flex-wrap gap-2">
                <Button variant="outline" type="button" className="min-h-11"
                  disabled={!index} onClick={() => changeIndex(index - 1)}>Previous image</Button>
                <Button variant="outline" type="button" className="min-h-11"
                  disabled={index + 1 >= image.count}
                  onClick={() => changeIndex(index + 1)}>Next image</Button>
              </div>}
            </>}
        </div>
      )}
    </section>
  );
}
