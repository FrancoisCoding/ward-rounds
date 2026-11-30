import { z } from 'zod';
import { fail, isSameOrigin, readJson, reply } from '@/lib/server/http';
import { createSupabase } from '@/lib/server/supabase';
import { dispatchQuiz, prepareQuizDispatch } from '@/lib/server/quiz-dispatch';
import { difficulties } from '@/lib/quiz-contract';

export const maxDuration = 300;

const inputSchema = z.object({
  difficulty: z.enum(difficulties),
  requestId: z.uuid(),
});
const fields = 'id,difficulty,status,created_at,updated_at,error_message';
const quizAction = z.object({ id: z.uuid(), action: z.enum(['resume', 'cancel', 'delete', 'retry']) });
const generationUnavailable = 'Quiz generation is temporarily unavailable. Try again later.';

export async function GET(request: Request,
  context: RouteContext<'/api/study-sets/[setId]/quizzes'>) {
  const supabase = await createSupabase();
  if (!supabase || !(await supabase.auth.getUser()).data.user) return fail('Sign in first.', 401);
  const { setId } = await context.params;
  const quizId = new URL(request.url).searchParams.get('quiz');
  if (!z.uuid().safeParse(setId).success) return fail('Study set not found.', 404);

  if (quizId) {
    if (!z.uuid().safeParse(quizId).success) return fail('Quiz not found.', 404);
    const { data, error } = await supabase.from('quiz_generation_jobs').select(`${fields},quiz`)
      .eq('study_set_id', setId).eq('id', quizId).eq('status', 'completed').maybeSingle();
    if (error) return fail('Could not load this quiz.', 503);
    return data ? reply(data) : fail('Quiz not found.', 404);
  }

  const { data, error } = await supabase.from('quiz_generation_jobs').select(fields)
    .eq('study_set_id', setId).order('created_at', { ascending: false }).limit(20);
  return error ? fail('Could not load quiz history.', 503) : reply(data);
}

export async function POST(request: Request,
  context: RouteContext<'/api/study-sets/[setId]/quizzes'>) {
  if (!isSameOrigin(request)) return fail('Request origin is not allowed.', 403);
  const supabase = await createSupabase();
  if (!supabase) return fail('Sign in first.', 401);
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return fail('Sign in first.', 401);
  const { setId } = await context.params;
  if (!z.uuid().safeParse(setId).success) return fail('Study set not found.', 404);
  const input = inputSchema.safeParse(await readJson(request));
  if (!input.success) return fail('Choose an available difficulty.', 400);

  const { data: previous, error: historyError } = await supabase.from('quiz_generation_requests')
    .select('job_id').eq('study_set_id', setId).eq('request_id', input.data.requestId).maybeSingle();
  if (historyError) return fail('Could not check quiz status.', 503);
  const standalone = process.env.QUIZ_RUNNER === 'standalone';
  const dispatchConfig = standalone ? null : await prepareQuizDispatch();
  if (!standalone && !dispatchConfig) return fail(generationUnavailable, 503);
  if (previous) {
    dispatchQuiz({ id: previous.job_id, ownerId: user.id, setId }, dispatchConfig);
    return reply({ id: previous.job_id }, 202);
  }

  const { data: sources, error: sourceError } = await supabase.from('study_sources')
    .select('id').eq('study_set_id', setId).eq('is_selected', true)
    .order('created_at').order('id').limit(25);
  if (sourceError) return fail('Could not load selected sources.', 503);
  if (!sources.length || sources.length > 24) return fail('Select 1 to 24 sources.', 422);

  const { data, error } = await supabase.rpc('enqueue_quiz_generation', {
    request_id: input.data.requestId,
    set_id: setId,
    quiz_difficulty: input.data.difficulty,
    selected_ids: sources.map(source => source.id),
    tokens: {},
  });
  if (error?.code === 'P0002') return fail('Study set not found.', 404);
  if (error?.code === '22023') return fail('Sources changed. Check the selection and retry.', 409);
  if (error?.code === '22000') return fail('Select at least one source with extracted text.', 422);
  if (error?.code === '54000') return fail('Wait for an active quiz to finish first.', 429);
  if (error) return fail('Could not queue the quiz.', 503);
  dispatchQuiz({ id: data, ownerId: user.id, setId }, dispatchConfig);
  return reply({ id: data }, 202);
}

export async function PATCH(request: Request,
  context: RouteContext<'/api/study-sets/[setId]/quizzes'>) {
  if (!isSameOrigin(request)) return fail('Request origin is not allowed.', 403);
  const supabase = await createSupabase();
  if (!supabase) return fail('Sign in first.', 401);
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return fail('Sign in first.', 401);
  const { setId } = await context.params;
  if (!z.uuid().safeParse(setId).success) return fail('Study set not found.', 404);
  const input = quizAction.safeParse(await readJson(request));
  if (!input.success) return fail('Choose a quiz and an available action.', 400);
  const { id, action } = input.data;

  if (action === 'retry') {
    const standalone = process.env.QUIZ_RUNNER === 'standalone';
    const config = standalone ? null : await prepareQuizDispatch();
    if (!standalone && !config) return fail(generationUnavailable, 503);
    const { error } = await supabase.rpc('retry_quiz_generation', { set_id: setId, quiz_id: id });
    if (error?.code === 'P0002') return fail('Quiz not found.', 404);
    if (error?.code === '55000') return fail('Another quiz is active or this quiz has changed.', 409);
    if (error?.code === '22000') {
      return fail('The original sources are unavailable. Select materials and generate a new quiz.',
        422);
    }
    if (error?.code === '54000') return fail('Wait for an active quiz to finish first.', 429);
    if (error) return fail('Could not retry this quiz.', 503);
    dispatchQuiz({ id, ownerId: user.id, setId }, config);
    return reply({ id }, 202);
  }
  if (action === 'resume') {
    const { data: job, error } = await supabase.from('quiz_generation_jobs').select('status')
      .eq('id', id).eq('study_set_id', setId).maybeSingle();
    if (error) return fail('Could not check quiz status.', 503);
    if (!job) return fail('Quiz not found.', 404);
    if (job.status !== 'queued' && job.status !== 'processing') return reply({ id });
    const target = { id, ownerId: user.id, setId };
    const config = process.env.QUIZ_RUNNER === 'standalone'
      ? null : await prepareQuizDispatch(target);
    return dispatchQuiz(target, config)
      ? reply({ id }, 202)
      : fail(generationUnavailable, 503);
  }
  const { error } = await supabase.rpc('manage_quiz_generation', {
    set_id: setId, quiz_id: id, action,
  });
  if (error?.code === 'P0002') return fail('Quiz not found.', 404);
  if (error?.code === '55000') return fail('Quiz status changed. Refresh and try again.', 409);
  return error ? fail('Could not update this quiz.', 503) : reply({ id });
}
