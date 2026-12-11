import { boneArtifactSchema } from '@/lib/skeleton-bones';
import { CapturedLoading } from './captured-layout';
import expanded from './bones/source-review-expanded.bones.json';
import collapsed from './bones/source-review-collapsed.bones.json';

const expandedResult = boneArtifactSchema.safeParse(expanded);
const collapsedResult = boneArtifactSchema.safeParse(collapsed);

/** Reserve the source heading, readable section, and navigation while owned data streams. */
export function CapturedSourceLoading({ label }: { label: string }) {
  return (
    <CapturedLoading
      name="source-review"
      label={label}
      expanded={expandedResult.success ? expandedResult.data.breakpoints : null}
      collapsed={collapsedResult.success ? collapsedResult.data.breakpoints : null}
    />
  );
}
