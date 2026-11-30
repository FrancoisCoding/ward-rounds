import { z } from 'zod';
import { fail, isSameOrigin, readJson, reply } from '@/lib/server/http';
import { createSupabase } from '@/lib/server/supabase';
import { difficulties } from '@/lib/quiz-contract';

const inputSchema = z.object({
  difficulty: z.enum(difficulties),
  requestId: z.uuid(),
});
const fields = 'id,difficulty,status,created_at,updated_at,error_message';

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
  if (!supabase || !(await supabase.auth.getUser()).data.user) return fail('Sign in first.', 401);
  const { setId } = await context.params;
  if (!z.uuid().safeParse(setId).success) return fail('Study set not found.', 404);
  const input = inputSchema.safeParse(await readJson(request));
  if (!input.success) return fail('Choose an available difficulty.', 400);

  const { data: previous, error: historyError } = await supabase.from('quiz_generation_requests')
    .select('job_id').eq('study_set_id', setId).eq('request_id', input.data.requestId).maybeSingle();
  if (historyError) return fail('Could not check quiz status.', 503);
  if (previous) return reply({ id: previous.job_id }, 202);

  const { data: sources, error: sourceError } = await supabase.from('study_sources')
    .select('id,kind,object_path').eq('study_set_id', setId).eq('is_selected', true)
    .order('created_at').order('id').limit(25);
  if (sourceError) return fail('Could not load selected sources.', 503);
  if (!sources.length || sources.length > 24) return fail('Select 1 to 24 sources.', 422);

  const originals = sources.filter(source => source.kind !== 'text');
  const tokens: Record<string, string> = {};
  if (originals.length) {
    const bucket = supabase.storage.from('study-materials');
    const { data: signed, error } = await bucket.createSignedUrls(
      originals.map(source => source.object_path), 24 * 60 * 60,
    );
    if (error) return fail('Could not prepare original sources. Try again.', 503);
    for (const source of originals) {
      const link = signed.find(item => item.path === source.object_path)?.signedUrl;
      if (!link) return fail('An original file is unavailable. Replace it and try again.', 422);
      const token = new URL(link).searchParams.get('token');
      if (!token) return fail('Could not prepare an original source.', 503);
      tokens[source.id] = token;
    }
  }

  const { data, error } = await supabase.rpc('enqueue_quiz_generation', {
    request_id: input.data.requestId,
    set_id: setId,
    quiz_difficulty: input.data.difficulty,
    selected_ids: sources.map(source => source.id),
    tokens,
  });
  if (error?.code === 'P0002') return fail('Study set not found.', 404);
  if (error?.code === '22023') return fail('Sources changed. Check the selection and retry.', 409);
  if (error?.code === '54000') return fail('Wait for an active quiz to finish first.', 429);
  return error ? fail('Could not queue the quiz.', 503) : reply({ id: data }, 202);
}
