import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

export const captureSources = [
  'app/study/overview-view.tsx',
  'app/discover/discovery-view.tsx',
  'app/discover/featured-quizzes.tsx',
  'app/discover/quiz-discovery-card.tsx',
  'app/study/sets/[setId]/plan/study-plan-view.tsx',
  'app/study/progress-history-view.tsx',
  'app/study/history-charts.tsx',
  'app/components/ui/chart.tsx',
  'app/components/ui/progress.tsx',
  'app/components/ui/table.tsx',
  'app/study/materials-view.tsx',
  'app/study/sources/[sourceId]/source-review-view.tsx',
  'app/study/selected-materials-view.tsx',
  'app/study/quiz-builder.tsx',
  'app/study/quiz-preview-view.tsx',
  'app/study/sets/[setId]/quizzes/[quizId]/owner-quiz-view.tsx',
  'app/study/sets/[setId]/quizzes/[quizId]/publication/publication-preview-view.tsx',
  'app/study/sets/[setId]/quizzes/[quizId]/publication/publication-form.tsx',
  'app/study/quiz-history.tsx',
  'app/study/quiz-task.tsx',
  'app/study/vocabulary-builder.tsx',
  'app/study/activity-cards.tsx',
  'app/study/activities/[activityId]/activity-review-heading.tsx',
  'app/study/activities/[activityId]/vocabulary-review-view.tsx',
  'app/study/activities/[activityId]/vocabulary-card.tsx',
  'app/components/ui/input.tsx',
  'app/components/ui/card.tsx',
  'app/components/ui/native-select.tsx',
  'app/components/ui/badge.tsx',
  'app/components/study-number.tsx',
  'app/components/ui/button.tsx',
  'app/components/ui/sidebar.tsx',
  'app/design-preview/skeletons/fixture.tsx',
  'app/application.css',
  'app/styles.css',
] as const;

/** Fingerprint the actual presentation and shared styles used for local Boneyard capture. */
export function captureSourceHashes() {
  return Object.fromEntries(
    captureSources.map((path) => [
      path,
      createHash('sha256').update(readFileSync(path, 'utf8').replace(/\r\n/g, '\n')).digest('hex'),
    ]),
  );
}
