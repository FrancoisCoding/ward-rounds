import { z } from 'zod';
import { quizPublicationActionSchema } from '@/lib/quiz-publication';
import { getDatabase } from '@/lib/server/database';
import { fail, isSameOrigin, readJson, reply } from '@/lib/server/http';
import { changeQuizPublication, QuizPublicationError } from '@/lib/server/quiz-publication';
import { createSupabase } from '@/lib/server/supabase';

type TContext = RouteContext<'/api/study-sets/[setId]/quizzes/[quizId]/publication'>;
const quizIdentity = z.object({ setId: z.uuid(), quizId: z.uuid() });

export async function PATCH(request: Request, context: TContext) {
  if (!isSameOrigin(request)) return fail('Request origin is not allowed.', 403);
  const identity = quizIdentity.safeParse(await context.params);
  if (!identity.success) return fail('Quiz not found.', 404);
  const supabase = await createSupabase();
  const user = supabase && (await supabase.auth.getUser()).data.user;
  if (!user) return fail('Sign in first.', 401);

  const action = quizPublicationActionSchema.safeParse(await readJson(request));
  if (!action.success) return fail('Enter a display name and confirm both sharing checks.', 400);
  const database = getDatabase();
  if (!database) return fail('Publishing is temporarily unavailable. Try again later.', 503);
  try {
    const publication = await changeQuizPublication(database, {
      ...identity.data, owner: user.id,
    }, action.data);
    return reply({ publication });
  } catch (error) {
    if (error instanceof QuizPublicationError) return fail(error.message, error.status);
    return fail('Could not change quiz visibility. Try again.', 503);
  }
}
