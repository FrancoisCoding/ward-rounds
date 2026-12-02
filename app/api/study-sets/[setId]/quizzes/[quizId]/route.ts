import { z } from 'zod';
import { fail, isSameOrigin, readJson, reply } from '@/lib/server/http';
import { createSupabase } from '@/lib/server/supabase';
import { ownerQuizSchema, quizDetailsResultSchema, saveQuizDetailsSchema } from '@/lib/quiz-detail';

type TContext = RouteContext<'/api/study-sets/[setId]/quizzes/[quizId]'>;
const identity = z.object({ setId: z.uuid(), quizId: z.uuid() });

export async function GET(_request: Request, context: TContext) {
  const ids = identity.safeParse(await context.params);
  if (!ids.success) return fail('Quiz not found.', 404);
  const supabase = await createSupabase();
  const user = supabase && (await supabase.auth.getUser()).data.user;
  if (!supabase || !user) return fail('Sign in first.', 401);
  const { setId, quizId } = ids.data;

  const { data: row, error } = await supabase.from('quiz_generation_jobs')
    .select('quiz, difficulty, current_revision, metadata_version, moderation_hold')
    .eq('id', quizId).eq('study_set_id', setId).eq('owner_id', user.id)
    .eq('status', 'completed').maybeSingle();
  if (error) return fail('Could not load this quiz.', 503);
  if (!row?.quiz) return fail('Quiz not found.', 404);

  const [sources, publication] = await Promise.all([
    supabase.from('study_sources').select('id,title')
      .eq('study_set_id', setId).eq('owner_id', user.id),
    supabase.rpc('read_own_quiz_publication', { target_set: setId, target_quiz: quizId }),
  ]);
  if (sources.error || publication.error) return fail('Could not load quiz details. Try again.', 503);
  const parsed = ownerQuizSchema.safeParse({
    quiz: row.quiz, difficulty: row.difficulty, revision: row.current_revision,
    moderationHold: row.moderation_hold, metadataVersion: row.metadata_version, sources: sources.data, publication: publication.data,
  });
  return parsed.success ? reply(parsed.data) : fail('Could not read the saved quiz.', 503);
}

export async function PATCH(request: Request, context: TContext) {
  if (!isSameOrigin(request)) return fail('Request origin is not allowed.', 403);
  const ids = identity.safeParse(await context.params);
  if (!ids.success) return fail('Quiz not found.', 404);
  const supabase = await createSupabase();
  const user = supabase && (await supabase.auth.getUser()).data.user;
  if (!supabase || !user) return fail('Sign in first.', 401);
  const input = saveQuizDetailsSchema.safeParse(await readJson(request, 8192));
  if (!input.success) return fail('Enter a valid quiz title, description, topic, and tags.', 400);
  const { data, error } = await supabase.rpc('save_quiz_creator_details', {
    target_set: ids.data.setId, target_quiz: ids.data.quizId, expected_revision: input.data.revision,
    new_title: input.data.title, new_description: input.data.description,
    new_topic: input.data.topic, new_tags: input.data.tags,
    new_author: input.data.author ?? null, expected_metadata_version: input.data.metadataVersion ?? null,
  });
  if (error?.code === 'P0002') return fail('Quiz not found.', 404);
  if (error?.code === 'PT409') {
    return fail('This quiz changed in another tab. Load the latest revision to compare.', 409);
  }
  if (error?.code === '22023') return fail('Enter valid details and an author for a public quiz.', 400);
  const result = quizDetailsResultSchema.safeParse(data);
  return !error && result.success ? reply(result.data) : fail('Could not save quiz details.', 503);
}
