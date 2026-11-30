import { z } from 'zod';
import { fail, isSameOrigin, readJson, reply } from '@/lib/server/http';
import { withWardAccount } from '@/lib/server/ward-http';
import { getWardMap, startWard } from '@/lib/server/ward-play';

const inputSchema = z.object({
  wardIndex: z.number().int().min(0).max(79),
  timed: z.boolean(),
  requestId: z.uuid(),
});

export async function GET(_request: Request, context: RouteContext<'/api/quizzes/[quizId]/wards'>) {
  const { quizId } = await context.params;
  if (!z.uuid().safeParse(quizId).success) return fail('Quiz not found.', 404);
  return withWardAccount(async (database, owner) => reply(await getWardMap(database, owner, quizId)));
}

export async function POST(request: Request, context: RouteContext<'/api/quizzes/[quizId]/wards'>) {
  if (!isSameOrigin(request)) return fail('Request origin is not allowed.', 403);
  const { quizId } = await context.params;
  if (!z.uuid().safeParse(quizId).success) return fail('Quiz not found.', 404);
  return withWardAccount(async (database, owner) => {
    const input = inputSchema.safeParse(await readJson(request));
    if (!input.success) return fail('Choose a valid ward.', 400);
    const { wardIndex, timed, requestId } = input.data;
    return reply({ id: await startWard(database, owner, quizId, wardIndex, timed, requestId) }, 201);
  });
}
