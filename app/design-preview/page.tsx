import type { Metadata } from 'next';
import Link from 'next/link';
import { z } from 'zod';
import { HomePreview } from './home-preview';
import { WorkspacePreview } from './workspace-preview';
import { previewSections } from './preview-data';

export const metadata: Metadata = {
  title: 'Product design preview',
  description: 'Review the proposed Ward Rounds homepage and study workspace.',
  robots: { index: false, follow: false },
};

/** Present the two approved design-review surfaces without replacing existing study routes. */
export default async function DesignPreviewPage({
  searchParams,
}: {
  searchParams: Promise<{ screen?: string; section?: string; set?: string }>;
}) {
  const params = await searchParams;
  const isWorkspace = params.screen === 'workspace';
  const section = z.enum(previewSections).safeParse(params.section).data ?? 'overview';
  return (
    <>
      <div className="preview-review-bar">
        <span>
          <strong>Design preview</strong>
          <span className="hidden sm:inline"> · Example data only</span>
        </span>
        <nav aria-label="Preview screens" className="flex gap-1">
          <Link href="/design-preview" aria-current={!isWorkspace ? 'page' : undefined}>
            Homepage
          </Link>
          <Link
            href="/design-preview?screen=workspace"
            aria-current={isWorkspace ? 'page' : undefined}
          >
            Workspace
          </Link>
        </nav>
      </div>
      {isWorkspace ? (
        <WorkspacePreview section={section} isEmpty={params.set === 'empty'} />
      ) : (
        <HomePreview />
      )}
    </>
  );
}
