import { z } from 'zod';
import { readStudyOverview } from '@/lib/server/study-overview';
import { fail, reply } from '@/lib/server/http';
import { withWardAccount } from '@/lib/server/ward-http';

/** Return saved resume, due-review, and recent-work metadata for this account's study set. */
export async function GET(
  _request: Request,
  context: RouteContext<'/api/study-sets/[setId]/overview'>,
) {
  const { setId } = await context.params;
  if (!z.uuid().safeParse(setId).success) return fail('Study set not found.', 404);
  return withWardAccount(async (database, owner) =>
    reply(await readStudyOverview(database, owner, setId)),
  );
}
