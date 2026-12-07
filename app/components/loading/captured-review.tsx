import { boneArtifactSchema } from '@/lib/skeleton-bones';
import { CapturedLoading } from './captured-layout';
import expanded from './bones/vocabulary-review-expanded.bones.json';
import collapsed from './bones/vocabulary-review-collapsed.bones.json';

const expandedResult = boneArtifactSchema.safeParse(expanded);
const collapsedResult = boneArtifactSchema.safeParse(collapsed);

/** Reserve the full vocabulary review layout after authenticated kind metadata is available. */
export function CapturedReviewLoading({ label }: { label: string }) {
  return (
    <CapturedLoading
      name="vocabulary-review"
      label={label}
      expanded={expandedResult.success ? expandedResult.data.breakpoints : null}
      collapsed={collapsedResult.success ? collapsedResult.data.breakpoints : null}
    />
  );
}
