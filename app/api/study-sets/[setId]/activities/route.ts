import { z } from 'zod';
import { activityInputSchema, activityRowSchema } from '@/lib/study-activities';
import { ActivityError, activityFields, queueActivity } from '@/lib/server/activity-store';
import { withActivityAccount, dispatchActivity } from '@/lib/server/activity-http';
import { isSameOrigin, readJson, reply, fail } from '@/lib/server/http';

export const maxDuration = 300;
interface IContext {
  params: Promise<{ setId: string }>;
}

/** List private activities without material or answer payloads. */
export async function GET(request: Request, context: IContext) {
  const { setId } = await context.params;
  if (!z.uuid().safeParse(setId).success) return fail('Study set not found.', 404);
  const kind = z
    .enum(['scenario', 'vocabulary'])
    .nullable()
    .safeParse(new URL(request.url).searchParams.get('kind'));
  if (!kind.success) return fail('Invalid activity kind.', 400);
  const page = z.coerce
    .number()
    .int()
    .min(1)
    .max(1000)
    .safeParse(new URL(request.url).searchParams.get('page') ?? 1);
  if (!page.success) return fail('Invalid page.', 400);
  return withActivityAccount(async (database, owner) => {
    const owned = await database.query('SELECT id FROM study_sets WHERE id=$1 AND owner_id=$2', [
      setId,
      owner,
    ]);
    if (!owned.rows.length) throw new ActivityError('Study set not found.', 404);
    const result = await database.query(
      `SELECT ${activityFields} FROM study_activities
      WHERE study_set_id=$1 AND owner_id=$2 AND ($4::text IS NULL OR kind=$4) ORDER BY created_at DESC,id DESC LIMIT 13 OFFSET $3`,
      [setId, owner, (page.data - 1) * 12, kind.data],
    );
    const items = activityRowSchema.array().parse(result.rows);
    const queued = items.find((item) => item.status === 'queued' || item.status === 'processing');
    if (queued) dispatchActivity(database, owner, queued.id);
    return reply({ items: items.slice(0, 12), hasMore: items.length > 12 });
  });
}

/** Queue an authenticated source-grounded scenario collection or vocabulary deck. */
export async function POST(request: Request, context: IContext) {
  if (!isSameOrigin(request)) return fail('Invalid request origin.', 403);
  const { setId } = await context.params;
  const input = activityInputSchema.safeParse(await readJson(request, 65536));
  if (!z.uuid().safeParse(setId).success) return fail('Study set not found.', 404);
  if (!input.success) return fail('Choose an activity and available options.', 400);
  return withActivityAccount(async (database, owner) => {
    if (!process.env.GEMINI_API_KEY && process.env.QUIZ_RUNNER !== 'standalone') {
      return fail('Generation is temporarily unavailable. Try again later.', 503);
    }
    const result = await queueActivity(database, owner, setId, input.data);
    dispatchActivity(database, owner, result.id);
    return reply(result, 202);
  });
}
