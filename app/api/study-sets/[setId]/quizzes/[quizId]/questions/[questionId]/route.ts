import { z } from 'zod';
import { saveQuizQuestionSchema } from '@/lib/quiz-question-edit';
import { getDatabase } from '@/lib/server/database';
import { fail, isSameOrigin, readJson, reply } from '@/lib/server/http';
import { QuizQuestionEditError, saveQuizQuestion } from '@/lib/server/quiz-question-edit';
import { createSupabase } from '@/lib/server/supabase';

type TContext = RouteContext<'/api/study-sets/[setId]/quizzes/[quizId]/questions/[questionId]'>;
const identity = z.object({
  setId: z.uuid(), quizId: z.uuid(), questionId: z.string().min(1).max(240),
});

export async function PATCH(request: Request, context: TContext) {
  if (!isSameOrigin(request)) return fail('Request origin is not allowed.', 403);
  const ids = identity.safeParse(await context.params);
  if (!ids.success) return fail('Question not found.', 404);

  const supabase = await createSupabase();
  const user = supabase && (await supabase.auth.getUser()).data.user;
  if (!user) return fail('Sign in first.', 401);
  const input = saveQuizQuestionSchema.safeParse(await readJson(request, 512 * 1024));
  if (!input.success) return fail('Enter valid question wording, answers, and feedback.', 400);
  const database = getDatabase();
  if (!database) return fail('Editing is temporarily unavailable. Try again later.', 503);

  try {
    return reply(await saveQuizQuestion(database, {
      ...ids.data, owner: user.id, revision: input.data.revision,
    }, input.data.question));
  } catch (error) {
    if (error instanceof QuizQuestionEditError) return fail(error.message, error.status);
    return fail('Could not save the question. Try again.', 503);
  }
}
