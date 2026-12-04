'use client';

import { useEffect, useRef } from 'react';
import { Button } from './ui/button';

/** Offer a safe retry without exposing server diagnostics or stale private content. */
export function RouteError({ onRetry }: { onRetry: () => void }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);
  return (
    <main id="main" className="mx-auto min-h-[65svh] w-full max-w-6xl px-4 py-8 sm:px-6">
      <h1 ref={heading} tabIndex={-1} className="text-3xl">
        This page could not load
      </h1>
      <p role="alert">Try loading it again. Your saved study data has not changed.</p>
      <Button onClick={onRetry}>Try again</Button>
    </main>
  );
}
