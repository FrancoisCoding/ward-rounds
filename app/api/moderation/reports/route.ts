import { z } from 'zod';
import { moderationInputSchema, moderationQueueSchema, moderationReportSchema } from '@/lib/quiz-reports';
import { fail, isSameOrigin, readJson, reply } from '@/lib/server/http';
import { createSupabase } from '@/lib/server/supabase';

export async function GET(request: Request) {
  const supabase = await createSupabase();
  if (!supabase || !(await supabase.auth.getUser()).data.user) return fail('Sign in first.', 401);
  const params = new URL(request.url).searchParams;
  if (params.has('report')) {
    const report = z.uuid().safeParse(params.get('report'));
    if (!report.success) return fail('Report not found.', 404);
    const result = await supabase.rpc('read_moderation_report', { target_report: report.data });
    if (result.error?.code === '42501') return fail('Moderator access required.', 403);
    if (result.error?.code === 'P0002') return fail('Report not found.', 404);
    const parsed = moderationReportSchema.safeParse(result.data);
    return !result.error && parsed.success ? reply(parsed.data) : fail('Could not load report.', 503);
  }
  const filters = z.object({
    status: z.enum(['open', 'resolved']), page: z.coerce.number().int().min(1).max(1000),
  }).safeParse({ status: params.get('status') ?? 'open', page: params.get('page') ?? 1 });
  if (!filters.success) return fail('Invalid queue filters.', 400);
  const result = await supabase.rpc('read_moderation_queue', {
    queue_status: filters.data.status, page_number: filters.data.page,
  });
  if (result.error?.code === '42501') return fail('Moderator access required.', 403);
  const parsed = moderationQueueSchema.safeParse(result.data);
  return !result.error && parsed.success ? reply(parsed.data) : fail('Could not load reports.', 503);
}

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return fail('Invalid request origin.', 403);
  const supabase = await createSupabase();
  if (!supabase || !(await supabase.auth.getUser()).data.user) return fail('Sign in first.', 401);
  const input = moderationInputSchema.safeParse(await readJson(request, 8192));
  if (!input.success) return fail('Choose an action and enter a moderation note.', 400);
  const { error } = await supabase.rpc('resolve_quiz_report', {
    target_report: input.data.reportId, resolution_action: input.data.action,
    moderator_note: input.data.note,
  });
  if (error?.code === '42501') return fail('Moderator access required.', 403);
  if (error?.code === 'PT409') return fail(error.message, 409);
  if (error?.code === 'P0002') return fail('Report not found.', 404);
  if (error) return fail('Could not resolve report.', 503);
  return reply({ saved: true });
}
