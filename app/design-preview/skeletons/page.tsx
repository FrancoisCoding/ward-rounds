import { z } from 'zod';
import { captureLayouts } from '@/lib/skeleton-bones';
import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import { SkeletonFixture } from './fixture';

export const metadata = {
  title: 'Local skeleton capture',
  robots: { index: false, follow: false },
};

/** Expose synthetic presentation fixtures only on an explicitly enabled loopback capture server. */
export default async function SkeletonCapturePage({
  searchParams,
}: {
  searchParams: Promise<{ sidebar?: string; loading?: string; layout?: string }>;
}) {
  const host = (await headers()).get('host');
  if (
    process.env.WARD_ROUNDS_SKELETON_CAPTURE !== '1' ||
    !host ||
    !/^(localhost|127\.0\.0\.1):\d+$/.test(host)
  )
    notFound();
  const params = await searchParams;
  return (
    <SkeletonFixture
      layout={z.enum(captureLayouts).safeParse(params.layout).data ?? 'study-overview'}
      isCollapsed={params.sidebar === 'collapsed'}
      isLoading={params.loading === '1'}
    />
  );
}
