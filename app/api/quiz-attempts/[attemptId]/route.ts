import { z } from 'zod';
import { fail, isSameOrigin, readJson, reply } from '@/lib/server/http';
import { withWardAccount } from '@/lib/server/ward-http';
import { changeAttempt, getAttempt } from '@/lib/server/ward-play';

import { attemptActionSchema } from '@/lib/ward-contract';

export async function GET(request: Request, context: RouteContext<'/api/quiz-attempts/[attemptId]'>) {
  const { attemptId } = await context.params;
  if (!z.uuid().safeParse(attemptId).success) return fail('Saved attempt not found.', 404);
  const expected = z.uuid().nullable().safeParse(new URL(request.url).searchParams.get('quizId'));
  if (!expected.success) return fail('Quiz not found.', 404);
  return withWardAccount(async (database, owner) =>
    reply(await getAttempt(database, owner, attemptId, expected.data ?? undefined)),
  );
}

export async function PATCH(request: Request,
  context: RouteContext<'/api/quiz-attempts/[attemptId]'>) {
  if (!isSameOrigin(request)) return fail('Request origin is not allowed.', 403);
  const { attemptId } = await context.params;
  if (!z.uuid().safeParse(attemptId).success) return fail('Saved attempt not found.', 404);
  return withWardAccount(async (database, owner) => {
    const action = attemptActionSchema.safeParse(await readJson(request));
    if (!action.success) return fail('Choose a valid response.', 400);
    return reply(await changeAttempt(database, owner, attemptId, action.data));
  });
}
