import { z } from 'zod';
import { difficulties, generatedQuizSchema } from './quiz-contract';
import { quizPublicationStatusSchema } from './quiz-publication';

export const quizDetailsInputSchema = z.object({
  title: z.string().trim().min(1).max(180),
  description: z.string().trim().max(800),
  topic: z.string().trim().max(80),
  tags: z.array(z.string().trim().min(1).max(32).refine(tag => !tag.includes(','))).max(6)
    .refine(tags => new Set(tags.map(tag => tag.toLowerCase())).size === tags.length),
}).strict();
export type TQuizDetailsInput = z.infer<typeof quizDetailsInputSchema>;

const revision = z.number().int().nonnegative().max(2_147_483_647);
export const saveQuizDetailsSchema = quizDetailsInputSchema.extend({ revision }).strict();
export const quizRevisionSchema = z.object({ revision });
export const ownerQuizSchema = quizRevisionSchema.extend({
  quiz: generatedQuizSchema,
  difficulty: z.enum(difficulties),
  publication: quizPublicationStatusSchema.nullable().optional(),
  sources: z.array(z.object({ id: z.uuid(), title: z.string() })),
});
export type TOwnerQuiz = z.infer<typeof ownerQuizSchema>;

/** Link to the owner-authorized detail and editing screen. */
export function ownerQuizUrl(setId: string, quizId: string) {
  return `/study/sets/${setId}/quizzes/${quizId}`;
}
