import { z } from 'zod';
import { leaderboardInputSchema, leaderboardSchema } from '@/lib/quiz-leaderboard';
import { fail, isSameOrigin, readJson, reply } from '@/lib/server/http';
import { createSupabase } from '@/lib/server/supabase';

type TContext = RouteContext<'/api/public-quizzes/[quizId]/leaderboard'>;
const filters = z.object({
  mode: z.enum(['timed', 'untimed']),
  page: z.coerce.number().int().min(1).max(1000),
});

async function handle(request: Request, context: TContext) {
  if (request.method !== 'GET' && !isSameOrigin(request)) return fail('Invalid request origin.', 403);
  const id = z.uuid().safeParse((await context.params).quizId);
  if (!id.success) return fail('Quiz not found.', 404);
  const supabase = await createSupabase();
  if (!supabase) return fail('Leaderboard is temporarily unavailable.', 503);
  if (request.method === 'GET') {
    const url = new URL(request.url);
    const input = filters.safeParse({
      mode: url.searchParams.get('mode') ?? 'timed', page: url.searchParams.get('page') ?? '1',
    });
    if (!input.success) return fail('Choose a valid leaderboard page.', 400);
    const { data, error } = await supabase.rpc('read_public_leaderboard', {
      target_quiz: id.data, timed_board: input.data.mode === 'timed', page_number: input.data.page,
    });
    if (error?.code === 'P0002') return fail('This quiz is no longer public.', 404);
    const parsed = leaderboardSchema.safeParse(data);
    return !error && parsed.success ? reply(parsed.data) : fail('Could not load high scores.', 503);
  }
  if (!(await supabase.auth.getUser()).data.user) return fail('Sign in to share a score.', 401);
  const input = leaderboardInputSchema.safeParse(await readJson(request));
  if (!input.success) return fail('Enter a display name without an email address or link.', 400);
  const action = input.data;
  const response = action.action === 'share'
    ? await supabase.rpc('share_quiz_score', {
      target_quiz: id.data, target_run: action.runId, public_name: action.displayName,
    })
    : await supabase.rpc('withdraw_quiz_score', { target_quiz: id.data, timed_board: action.timed });
  if (response.error?.code === 'P0002') return fail('This quiz is no longer public.', 404);
  if (response.error?.code === 'PT429') return fail('Try again after a short break.', 429);
  if (response.error?.code === 'PT409') return fail('Complete a run on the current quiz to share it.', 409);
  if (response.error) return fail('Could not update your shared score.', 503);
  return reply({ saved: true });
}
export const GET = handle;
export const POST = handle;
