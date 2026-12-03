import { z } from 'zod';

export const studyViews = ['overview', 'materials', 'quizzes', 'vocabulary', 'progress'] as const;
export const studyViewSchema = z.enum(studyViews);
export type TStudyView = z.infer<typeof studyViewSchema>;

/** Keep study destinations addressable and preserve the selected course context. */
export function studyUrl(view: TStudyView, setId?: string | null) {
  if (setId && view === 'vocabulary') return '/study/sets/' + setId + '/activities?kind=vocabulary';
  if (setId && view === 'progress') return '/study/sets/' + setId + '/plan';
  const params = new URLSearchParams({ view });
  if (setId) params.set('setId', setId);
  return '/study?' + params.toString();
}
