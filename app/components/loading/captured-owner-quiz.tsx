import { boneArtifactSchema } from '@/lib/skeleton-bones';
import { CapturedLoading } from './captured-layout';
import detailsExpanded from './bones/owner-quiz-expanded.bones.json';
import detailsCollapsed from './bones/owner-quiz-collapsed.bones.json';
import publicationExpanded from './bones/quiz-publication-expanded.bones.json';
import publicationCollapsed from './bones/quiz-publication-collapsed.bones.json';

const layouts = {
  details: {
    name: 'owner-quiz',
    expanded: boneArtifactSchema.safeParse(detailsExpanded),
    collapsed: boneArtifactSchema.safeParse(detailsCollapsed),
  },
  publication: {
    name: 'quiz-publication',
    expanded: boneArtifactSchema.safeParse(publicationExpanded),
    collapsed: boneArtifactSchema.safeParse(publicationCollapsed),
  },
};

/** Reserve the real quiz layout using its pre-generated responsive geometry. */
export function CapturedOwnerQuizLoading({
  part,
  label,
  isCompact = false,
}: {
  part: 'details' | 'publication';
  label: string;
  isCompact?: boolean;
}) {
  const layout = layouts[part];
  return (
    <CapturedLoading
      name={layout.name}
      label={label}
      isCompact={isCompact}
      expanded={layout.expanded.success ? layout.expanded.data.breakpoints : null}
      collapsed={layout.collapsed.success ? layout.collapsed.data.breakpoints : null}
    />
  );
}
