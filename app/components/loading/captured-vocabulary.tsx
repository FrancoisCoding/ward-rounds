import { boneArtifactSchema } from '@/lib/skeleton-bones';
import { CapturedLoading } from './captured-layout';
import libraryExpanded from './bones/vocabulary-library-expanded.bones.json';
import libraryCollapsed from './bones/vocabulary-library-collapsed.bones.json';
import cardsExpanded from './bones/activity-cards-expanded.bones.json';
import cardsCollapsed from './bones/activity-cards-collapsed.bones.json';

const layouts = {
  library: {
    name: 'vocabulary-library',
    expanded: boneArtifactSchema.safeParse(libraryExpanded),
    collapsed: boneArtifactSchema.safeParse(libraryCollapsed),
  },
  cards: {
    name: 'activity-cards',
    expanded: boneArtifactSchema.safeParse(cardsExpanded),
    collapsed: boneArtifactSchema.safeParse(cardsCollapsed),
  },
};

/** Reserve the real vocabulary layout using its pre-generated responsive geometry. */
export function CapturedVocabularyLoading({
  part,
  label,
  isCompact = part === 'cards',
}: {
  part: 'library' | 'cards';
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
