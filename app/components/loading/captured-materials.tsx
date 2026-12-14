import { boneArtifactSchema } from '@/lib/skeleton-bones';
import { CapturedLoading } from './captured-layout';
import expanded from './bones/materials-expanded.bones.json';
import collapsed from './bones/materials-collapsed.bones.json';

const expandedResult = boneArtifactSchema.safeParse(expanded);
const collapsedResult = boneArtifactSchema.safeParse(collapsed);

/** Reserve the material summary and source rows using their real responsive geometry. */
export function CapturedMaterialsLoading({ label }: { label: string }) {
  return (
    <CapturedLoading
      name="materials"
      label={label}
      expanded={expandedResult.success ? expandedResult.data.breakpoints : null}
      collapsed={collapsedResult.success ? collapsedResult.data.breakpoints : null}
    />
  );
}
