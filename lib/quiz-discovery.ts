import { z } from 'zod';
import { publicQuizSchema } from './quiz-publication';

export const discoveryFiltersSchema = z.object({
  setId: z.uuid().optional(),
  period: z.enum(['week', 'month']).default('week'),
  q: z.string().trim().max(160).default(''),
  difficulty: z.enum(['', 'easy', 'medium', 'hard']).default(''),
  topic: z.string().trim().max(80).default(''),
  page: z.coerce.number().int().min(1).max(1000).default(1),
});
export type TDiscoveryFilters = z.infer<typeof discoveryFiltersSchema>;

export const discoveryQuizSchema = publicQuizSchema.extend({
  id: z.uuid(), likes: z.number().int().nonnegative(),
});
export type TDiscoveryQuiz = z.infer<typeof discoveryQuizSchema>;
export const discoveryResultsSchema = z.object({
  total: z.number().int().nonnegative(),
  items: z.array(discoveryQuizSchema).max(12),
});

export const featuredQuizzesSchema = z.array(discoveryQuizSchema.extend({
  players: z.number().int().positive(),
})).max(6);
export type TFeaturedQuizzes = z.infer<typeof featuredQuizzesSchema>;

/** Keep discovery filters in the URL when moving between result pages. */
export function discoveryUrl(filters: TDiscoveryFilters, page: number) {
  const params = new URLSearchParams();
  if (filters.setId) params.set('setId', filters.setId);
  if (filters.q) params.set('q', filters.q);
  if (filters.difficulty) params.set('difficulty', filters.difficulty);
  if (filters.topic) params.set('topic', filters.topic);
  if (filters.period === 'month') params.set('period', 'month');
  if (page > 1) params.set('page', String(page));
  return '/discover' + (params.size ? '?' + params.toString() : '');
}
