import { z } from 'zod';
import { fail, isSameOrigin, readJson, reply } from '@/lib/server/http';
import { readStudyPlan, updateExamDate } from '@/lib/server/study-progress';
import { withWardAccount } from '@/lib/server/ward-http';

const date = z.iso.date();

export async function GET(request: Request, context: RouteContext<'/api/study-sets/[setId]/plan'>) {
  const { setId } = await context.params;
  if (!z.uuid().safeParse(setId).success) return fail('Study set not found.', 404);
  const today = date.safeParse(new URL(request.url).searchParams.get('today'));
  if (!today.success) return fail('Enter a valid date.', 400);
  return withWardAccount(async (database, owner) =>
    reply(await readStudyPlan(database, owner, setId, today.data)));
}

export async function PATCH(request: Request, context: RouteContext<'/api/study-sets/[setId]/plan'>) {
  if (!isSameOrigin(request)) return fail('Request origin is not allowed.', 403);
  const { setId } = await context.params;
  if (!z.uuid().safeParse(setId).success) return fail('Study set not found.', 404);
  const input = z.object({ examDate: date.nullable() }).safeParse(await readJson(request));
  if (!input.success) return fail('Choose a valid exam date.', 400);
  return withWardAccount(async (database, owner) => {
    await updateExamDate(database, owner, setId, input.data.examDate);
    return reply({ examDate: input.data.examDate });
  });
}
