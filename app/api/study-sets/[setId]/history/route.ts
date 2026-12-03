import { z } from 'zod';
import { historyFiltersSchema } from '@/lib/progress-history';
import { readProgressHistory } from '@/lib/server/progress-history';
import { fail, reply } from '@/lib/server/http';
import { withWardAccount } from '@/lib/server/ward-http';

/** Return private comparable results from the full requested history window. */
export async function GET(request: Request, context: RouteContext<'/api/study-sets/[setId]/history'>) {
  const { setId } = await context.params;
  if (!z.uuid().safeParse(setId).success) return fail('Study set not found.', 404);
  const params = new URL(request.url).searchParams;
  const filters = historyFiltersSchema.safeParse({
    days: params.get('days') ?? undefined, quizId: params.get('quizId') ?? undefined,
  });
  if (!filters.success) return fail('Choose a 7, 30, or 90 day history window and a valid quiz.', 400);
  return withWardAccount(async (database, owner) =>
    reply(await readProgressHistory(database, owner, setId, filters.data)));
}
