import { z } from 'zod';

export const historyDays = [7, 30, 90] as const;
export const historyFiltersSchema = z.object({
  days: z.coerce
    .number()
    .pipe(z.union([z.literal(7), z.literal(30), z.literal(90)]))
    .default(30),
  quizId: z.uuid().optional(),
});
export type THistoryFilters = z.infer<typeof historyFiltersSchema>;
export const historyQuizSchema = z.object({
  id: z.uuid(),
  title: z.string().min(1),
  difficulty: z.enum(['easy', 'medium', 'hard']),
  currentRevision: z.number().int().nonnegative(),
});
const historyResultSchema = z.object({
  id: z.uuid(),
  completedAt: z.iso.datetime(),
  accuracy: z.number().min(0).max(100),
  points: z.number().nonnegative().nullable(),
});
export const historyCohortSchema = z.object({
  key: z.string(),
  revision: z.number().int().nonnegative(),
  questionStart: z.number().int().nonnegative(),
  questionCount: z.number().int().positive(),
  timed: z.boolean(),
  scoringVersion: z.union([z.literal(0), z.literal(1)]),
  results: z.array(historyResultSchema),
});
export const progressHistorySchema = z.object({
  days: z.union([z.literal(7), z.literal(30), z.literal(90)]),
  from: z.iso.datetime(),
  to: z.iso.datetime(),
  quizzes: z.array(historyQuizSchema),
  selectedQuizId: z.uuid().nullable(),
  cohorts: z.array(historyCohortSchema),
});
export type TProgressHistory = z.infer<typeof progressHistorySchema>;
export type THistoryCohort = z.infer<typeof historyCohortSchema>;
