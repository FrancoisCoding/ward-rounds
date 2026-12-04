'use client';

import { RouteError } from '@/app/components/route-error';

/** Recover a failed route without displaying private server diagnostics. */
export default function ErrorPage({ retry }: { retry: () => void }) {
  return <RouteError onRetry={retry} />;
}
