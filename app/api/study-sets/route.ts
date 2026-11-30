import { z } from 'zod';
import { fail, isSameOrigin, readJson, reply } from '@/lib/server/http';
import { createSupabase } from '@/lib/server/supabase';

const studySetInput = z.object({ title: z.string().trim().min(1).max(100) });
const setFields = 'id,title,created_at';

export async function GET() {
  const supabase = await createSupabase();
  if (!supabase || !(await supabase.auth.getUser()).data.user) return fail('Sign in first.', 401);
  const { data, error } = await supabase.from('study_sets').select(setFields)
    .order('created_at', { ascending: false }).order('id', { ascending: false });
  return error ? fail('Could not load study sets.', 503) : reply(data);
}

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return fail('Request origin is not allowed.', 403);
  const supabase = await createSupabase();
  if (!supabase || !(await supabase.auth.getUser()).data.user) return fail('Sign in first.', 401);
  const input = studySetInput.safeParse(await readJson(request));
  if (!input.success) return fail('Enter a study set name up to 100 characters.', 400);
  const { data, error } = await supabase.from('study_sets').insert(input.data)
    .select(setFields).single();
  return error ? fail('Could not create the study set.', 503) : reply(data, 201);
}
