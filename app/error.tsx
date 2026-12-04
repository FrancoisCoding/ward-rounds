'use client';

import { SiteHeader } from '@/app/components/site-header';
import { RouteError } from '@/app/components/route-error';

/** Recover a failed route without displaying private server diagnostics. */
export default function ErrorPage({ retry }: { retry: () => void }) {
  return (
    <>
      <SiteHeader />
      <RouteError onRetry={retry} />
    </>
  );
}
