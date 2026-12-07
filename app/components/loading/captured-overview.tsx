import { boneArtifactSchema } from '@/lib/skeleton-bones';
import { CapturedLoading } from './captured-layout';
import expanded from './bones/study-overview-expanded.bones.json';
import collapsed from './bones/study-overview-collapsed.bones.json';

const expandedResult = boneArtifactSchema.safeParse(expanded);
const collapsedResult = boneArtifactSchema.safeParse(collapsed);

/** Render Boneyard's captured overview geometry on the first frame, without client measurement. */
export function CapturedOverviewLoading({ label }: { label: string }) {
  return (
    <CapturedLoading
      label={label}
      name="study-overview"
      expanded={expandedResult.success ? expandedResult.data.breakpoints : null}
      collapsed={collapsedResult.success ? collapsedResult.data.breakpoints : null}
    />
  );
}
