import { z } from 'zod';
import { commentCursorSchema, quizCommentInputSchema, quizCommentsSchema } from '@/lib/quiz-comments';
import { fail, isSameOrigin, readJson, reply } from '@/lib/server/http';
import { createSupabase } from '@/lib/server/supabase';

type TContext = RouteContext<'/api/public-quizzes/[quizId]/comments'>;
const changedSchema = z.object({ saved: z.literal(true) });

async function handle(request: Request, context: TContext) {
  if (request.method !== 'GET' && !isSameOrigin(request)) return fail('Invalid request origin.', 403);
  const id = z.uuid().safeParse((await context.params).quizId);
  if (!id.success) return fail('Quiz not found.', 404);
  const supabase = await createSupabase();
  if (!supabase) return fail('Comments are temporarily unavailable.', 503);
  if (request.method === 'GET') {
    const url = new URL(request.url);
    const cursor = url.searchParams.has('before') ? commentCursorSchema.safeParse({
      createdAt: url.searchParams.get('before'), id: url.searchParams.get('id'),
    }) : null;
    if (cursor && !cursor.success) return fail('Invalid comment page.', 400);
    const { data, error } = await supabase.rpc('read_quiz_comments', {
      target_quiz: id.data,
      before_time: cursor?.success ? cursor.data.createdAt : null,
      before_id: cursor?.success ? cursor.data.id : null,
    });
    if (error?.code === 'P0002') return fail('This quiz is no longer public.', 404);
    const parsed = quizCommentsSchema.safeParse(data);
    return !error && parsed.success ? reply(parsed.data) : fail('Could not load comments.', 503);
  }
  if (!(await supabase.auth.getUser()).data.user) return fail('Sign in to comment.', 401);
  const input = quizCommentInputSchema.safeParse(await readJson(request, 16384));
  if (!input.success) return fail('Enter a comment and a display name without an email or link.', 400);
  const action = input.data;
  const { error } = await supabase.rpc('change_quiz_comment', {
    target_quiz: id.data, change_action: action.action,
    comment_id: 'id' in action ? action.id : null,
    expected_version: 'version' in action ? action.version : 0,
    new_body: 'body' in action ? action.body : '',
    new_display_name: 'displayName' in action ? action.displayName : '',
  });
  if (error?.code === 'P0002') return fail('Quiz or comment is unavailable.', 404);
  if (error?.code === '42501') return fail('You cannot change this comment or setting.', 403);
  if (error?.code === 'PT409') return fail(error.message, 409);
  if (error?.code === 'PT429') return fail('Try again after a short break.', 429);
  if (error) return fail('Could not save your comment. Try again.', 503);
  return reply(changedSchema.parse({ saved: true }));
}
export const GET = handle;
export const POST = handle;
