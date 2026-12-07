import { boneArtifactSchema } from '@/lib/skeleton-bones';
import { CapturedLoading } from './captured-layout';
import libraryExpanded from './bones/quiz-library-expanded.bones.json';
import libraryCollapsed from './bones/quiz-library-collapsed.bones.json';
import historyExpanded from './bones/quiz-history-expanded.bones.json';
import historyCollapsed from './bones/quiz-history-collapsed.bones.json';

const layouts = {
  library: {
    name: 'quiz-library',
    expanded: boneArtifactSchema.safeParse(libraryExpanded),
    collapsed: boneArtifactSchema.safeParse(libraryCollapsed),
  },
  history: {
    name: 'quiz-history',
    expanded: boneArtifactSchema.safeParse(historyExpanded),
    collapsed: boneArtifactSchema.safeParse(historyCollapsed),
  },
};

/** Reserve the real quiz layout using its pre-generated responsive geometry. */
export function CapturedQuizLoading({
  part,
  label,
  isCompact = part === 'history',
}: {
  part: 'library' | 'history';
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
