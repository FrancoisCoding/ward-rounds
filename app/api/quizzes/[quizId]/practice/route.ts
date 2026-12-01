import { z } from 'zod';
import { fail, isSameOrigin, readJson, reply } from '@/lib/server/http';
import { createPracticeQuiz } from '@/lib/server/practice-quiz';
import { dispatchQuiz, prepareQuizDispatch } from '@/lib/server/quiz-dispatch';
import { withWardAccount } from '@/lib/server/ward-http';

export const maxDuration = 300;

export async function POST(request: Request,
  context: RouteContext<'/api/quizzes/[quizId]/practice'>) {
  if (!isSameOrigin(request)) return fail('Request origin is not allowed.', 403);
  const { quizId } = await context.params;
  if (!z.uuid().safeParse(quizId).success) return fail('Quiz not found.', 404);
  const input = z.object({ mode: z.enum(['missed','rematch']), requestId: z.uuid() })
    .safeParse(await readJson(request));
  if (!input.success) return fail('Choose a practice mode.', 400);

  return withWardAccount(async (database, owner) => {
    const { mode, requestId } = input.data;
    const standalone = process.env.QUIZ_RUNNER === 'standalone';
    const config = mode === 'rematch' && !standalone ? await prepareQuizDispatch() : null;
    if (mode === 'rematch' && !standalone && !config) {
      return fail('Quiz generation is temporarily unavailable.', 503);
    }
    const result = await createPracticeQuiz(database, owner, quizId, requestId, mode);
    if (result.queued) dispatchQuiz({ id: result.id, ownerId: owner, setId: result.setId }, config);
    return reply(result, result.queued ? 202 : 201);
  });
}
