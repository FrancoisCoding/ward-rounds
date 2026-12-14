import { boneArtifactSchema } from '@/lib/skeleton-bones';
import { CapturedLoading } from './captured-layout';
import planExpanded from './bones/study-plan-expanded.bones.json';
import planCollapsed from './bones/study-plan-collapsed.bones.json';
import historyExpanded from './bones/progress-history-expanded.bones.json';
import historyCollapsed from './bones/progress-history-collapsed.bones.json';
import resultsExpanded from './bones/progress-results-expanded.bones.json';
import resultsCollapsed from './bones/progress-results-collapsed.bones.json';
import chartsExpanded from './bones/progress-charts-expanded.bones.json';
import chartsCollapsed from './bones/progress-charts-collapsed.bones.json';

const layouts = {
  plan: {
    name: 'study-plan',
    expanded: boneArtifactSchema.safeParse(planExpanded),
    collapsed: boneArtifactSchema.safeParse(planCollapsed),
  },
  history: {
    name: 'progress-history',
    expanded: boneArtifactSchema.safeParse(historyExpanded),
    collapsed: boneArtifactSchema.safeParse(historyCollapsed),
  },
  results: {
    name: 'progress-results',
    expanded: boneArtifactSchema.safeParse(resultsExpanded),
    collapsed: boneArtifactSchema.safeParse(resultsCollapsed),
  },
  charts: {
    name: 'progress-charts',
    expanded: boneArtifactSchema.safeParse(chartsExpanded),
    collapsed: boneArtifactSchema.safeParse(chartsCollapsed),
  },
};

/** Reserve each independent progress region using its live presentation geometry. */
export function CapturedProgressLoading({
  part,
  label,
}: {
  part: keyof typeof layouts;
  label: string;
}) {
  const layout = layouts[part];
  const loading = (
    <CapturedLoading
      name={layout.name}
      label={label}
      isCompact
      expanded={layout.expanded.success ? layout.expanded.data.breakpoints : null}
      collapsed={layout.collapsed.success ? layout.collapsed.data.breakpoints : null}
    />
  );
  return part === 'history' ? <div className="mb-8">{loading}</div> : loading;
}
