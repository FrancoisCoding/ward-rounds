import { z } from 'zod';
import { fail, isSameOrigin, readJson, reply } from '@/lib/server/http';
import { changeQuizHighlight, readQuizHighlights } from '@/lib/server/quiz-highlights';
import { withWardAccount } from '@/lib/server/ward-http';

const highlight = z.object({
  questionId: z.string().min(1).max(80),
  excerpt: z.string().trim().min(1).max(500),
  remove: z.boolean(),
});

export async function GET(_request: Request,
  context: RouteContext<'/api/quizzes/[quizId]/highlights'>) {
  const { quizId } = await context.params;
  if (!z.uuid().safeParse(quizId).success) return fail('Quiz not found.', 404);
  return withWardAccount(async (database, owner) =>
    reply(await readQuizHighlights(database, owner, quizId)));
}

export async function PATCH(request: Request,
  context: RouteContext<'/api/quizzes/[quizId]/highlights'>) {
  if (!isSameOrigin(request)) return fail('Request origin is not allowed.', 403);
  const { quizId } = await context.params;
  if (!z.uuid().safeParse(quizId).success) return fail('Quiz not found.', 404);
  const input = highlight.safeParse(await readJson(request));
  if (!input.success) return fail('Enter an excerpt of up to 500 characters.', 400);
  return withWardAccount(async (database, owner) => {
    const { questionId, excerpt, remove } = input.data;
    await changeQuizHighlight(database, owner, quizId, questionId, excerpt, remove);
    return reply(await readQuizHighlights(database, owner, quizId));
  });
}
