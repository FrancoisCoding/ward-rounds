import { z } from 'zod';

export const quizLikesSchema = z.object({
  count: z.number().int().nonnegative(),
  hasLiked: z.boolean(),
  canLike: z.boolean(),
});
export type TQuizLikes = z.infer<typeof quizLikesSchema>;
export const quizLikeInputSchema = z.object({ shouldLike: z.boolean() }).strict();
