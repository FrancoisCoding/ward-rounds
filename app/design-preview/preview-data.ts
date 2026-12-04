export const previewSections = [
  'overview',
  'materials',
  'quizzes',
  'vocabulary',
  'progress',
  'discovery',
] as const;
export type TPreviewSection = (typeof previewSections)[number];

/** Keep all illustrative history explicit and separate from real attempt data. */
export const exampleHistory = [
  { label: 'Attempt 1', accuracy: 54, points: 270 },
  { label: 'Attempt 2', accuracy: 62, points: 310 },
  { label: 'Attempt 3', accuracy: 68, points: 340 },
  { label: 'Attempt 4', accuracy: 74, points: 370 },
  { label: 'Attempt 5', accuracy: 78, points: 390 },
  { label: 'Attempt 6', accuracy: 86, points: 430 },
];

/** Build shareable prototype links while keeping actual product routes unchanged. */
export function previewUrl(section: TPreviewSection, isEmpty = false) {
  return '/design-preview?screen=workspace&section=' + section + (isEmpty ? '&set=empty' : '');
}
