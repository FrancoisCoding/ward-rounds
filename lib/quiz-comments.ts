import { z } from 'zod';

export const commentCursorSchema = z.object({ createdAt: z.iso.datetime({ offset: true }), id: z.uuid() });
export const quizCommentSchema = z.object({
  id: z.uuid(), body: z.string(), displayName: z.string(), version: z.number().int().nonnegative(),
  createdAt: z.iso.datetime({ offset: true }), isEdited: z.boolean(),
  canEdit: z.boolean().nullable().transform(Boolean), publicationRevision: z.number().int().positive(),
});
export type TQuizComment = z.infer<typeof quizCommentSchema>;
export const quizCommentsSchema = z.object({
  enabled: z.boolean(), canPost: z.boolean(), canManage: z.boolean().nullable().transform(Boolean),
  isSignedIn: z.boolean(), items: z.array(quizCommentSchema).max(12),
  nextCursor: commentCursorSchema.nullable(),
});
export type TQuizComments = z.infer<typeof quizCommentsSchema>;

const content = {
  body: z.string().trim().min(1).max(2000),
  displayName: z.string().trim().min(1).max(60).refine(name =>
    !/[@<>\u0000-\u001f\u007f]|:\/\/|www\./i.test(name)),
};
export const quizCommentInputSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('create'), id: z.uuid(), ...content }).strict(),
  z.object({ action: z.literal('edit'), id: z.uuid(),
    version: z.number().int().nonnegative(), ...content }).strict(),
  z.object({ action: z.literal('delete'), id: z.uuid(),
    version: z.number().int().nonnegative() }).strict(),
  z.object({ action: z.enum(['open', 'close']) }).strict(),
]);
export type TQuizCommentInput = z.infer<typeof quizCommentInputSchema>;
