import { z } from 'zod';
import { fail, isSameOrigin, readJson, reply } from '@/lib/server/http';
import { withWardAccount } from '@/lib/server/ward-http';
import { changeAttempt, getAttempt } from '@/lib/server/ward-play';

const questionId = z.string().min(1).max(100);
const actionSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('advance'), questionId }),
  z.object({ action: z.literal('pause'), questionId }),
  z.object({ action: z.literal('resume'), questionId }),
  z.object({
    action: z.literal('answer'),
    questionId,
    choiceIds: z.array(z.string().min(1).max(100)).max(7),
    response: z.string().trim().max(600),
  }),
]);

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
    const action = actionSchema.safeParse(await readJson(request));
    if (!action.success) return fail('Choose a valid response.', 400);
    return reply(await changeAttempt(database, owner, attemptId, action.data));
  });
}
