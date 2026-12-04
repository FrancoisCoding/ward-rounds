import { z } from 'zod';
import { quizLikeInputSchema, quizLikesSchema } from '@/lib/quiz-likes';
import { fail, isSameOrigin, readJson, reply } from '@/lib/server/http';
import { createSupabase } from '@/lib/server/supabase';

type TContext = RouteContext<'/api/public-quizzes/[quizId]/likes'>;

async function handle(request: Request, context: TContext) {
  if (request.method !== 'GET' && !isSameOrigin(request)) return fail('Invalid request origin.', 403);
  const id = z.uuid().safeParse((await context.params).quizId);
  if (!id.success) return fail('Quiz not found.', 404);
  const supabase = await createSupabase();
  if (!supabase) return fail('Likes are temporarily unavailable.', 503);

  let result;
  if (request.method === 'POST') {
    const user = (await supabase.auth.getUser()).data.user;
    if (!user) return fail('Sign in to like a quiz.', 401);
    const input = quizLikeInputSchema.safeParse(await readJson(request));
    if (!input.success) return fail('Choose a valid like action.', 400);
    result = await supabase.rpc('set_quiz_like', {
      target_quiz: id.data, should_like: input.data.shouldLike,
    });
  } else {
    result = await supabase.rpc('read_quiz_likes', { target_quiz: id.data });
  }
  if (result.error?.code === 'P0002') return fail('This quiz is no longer public.', 404);
  if (result.error?.code === 'PT429') return fail('Try again after a short break.', 429);
  const parsed = quizLikesSchema.safeParse(result.data);
  return !result.error && parsed.success ? reply(parsed.data)
    : fail('Could not load likes. Try again.', 503);
}

export const GET = handle;
export const POST = handle;
