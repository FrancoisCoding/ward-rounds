import { z } from 'zod';

const savedWorkSchema = z.object({ id: z.uuid(), title: z.string().min(1) });
export const studyOverviewSchema = z.object({
  hasMaterials: z.boolean(),
  resume: savedWorkSchema
    .extend({
      quizId: z.uuid(),
      answeredQuestions: z.number().int().nonnegative(),
      questionCount: z.number().int().positive(),
      revision: z.number().int().nonnegative(),
      startedAt: z.iso.datetime(),
    })
    .nullable(),
  dueDecks: z.array(savedWorkSchema.extend({ due: z.number().int().positive() })).max(3),
  readyQuiz: savedWorkSchema.nullable(),
  recent: z
    .array(
      savedWorkSchema.extend({
        kind: z.enum(['quiz', 'vocabulary', 'source']),
        createdAt: z.iso.datetime(),
      }),
    )
    .max(5),
});
export type TStudyOverview = z.infer<typeof studyOverviewSchema>;
