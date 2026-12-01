import { z } from 'zod';
import { difficulties } from './quiz-contract';

const publicationId = z.number().int().positive().max(2_147_483_647);

export const quizPublicationStatusSchema = z.object({
  id: publicationId,
  privateRevision: z.number().int().nonnegative().max(2_147_483_647),
  displayName: z.string().trim().min(1).max(60),
});

export const quizPublicationActionSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('publish'),
    publicationId: publicationId.nullable(),
    revision: z.number().int().nonnegative().max(2_147_483_647),
    displayName: z.string().trim().min(1).max(60).refine(name =>
      !/[@<>\u0000-\u001f\u007f]|:\/\/|www\./i.test(name)),
    hasSharingPermission: z.literal(true),
    hasRemovedIdentifiers: z.literal(true),
  }).strict(),
  z.object({ action: z.literal('withdraw'), publicationId }).strict(),
]);

export type TQuizPublicationAction = z.infer<typeof quizPublicationActionSchema>;
export type TQuizPublicationStatus = z.infer<typeof quizPublicationStatusSchema>;

export const quizPublicationResultSchema = z.object({
  publication: quizPublicationStatusSchema.nullable(),
});

export const publicQuizSchema = z.object({
  title: z.string().min(1),
  description: z.string(),
  topic: z.string(),
  tags: z.array(z.string()),
  questionCount: z.number().int().positive(),
  difficulty: z.enum(difficulties),
  displayName: z.string().min(1),
});

/** Link to the quiz's public listing, which is only visible while published. */
export function publicQuizUrl(quizId: string) {
  return `/quizzes/${quizId}`;
}
