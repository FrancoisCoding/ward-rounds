import { z } from 'zod';
import { fail, isSameOrigin, readJson, reply } from '@/lib/server/http';
import { createSupabase } from '@/lib/server/supabase';

const credentials = z.object({ email: z.email(), password: z.string().min(1).max(256) });

export async function GET() {
  const supabase = await createSupabase();
  if (!supabase) return reply({ email: null, isConfigured: false });
  const { data } = await supabase.auth.getUser();
  return reply({ email: data.user?.email ?? null, isConfigured: true });
}

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return fail('Request origin is not allowed.', 403);
  const input = credentials.safeParse(await readJson(request));
  if (!input.success) return fail('Enter a valid email and password.', 400);
  const supabase = await createSupabase();
  if (!supabase) return fail('Pilot sign-in is unavailable.', 503);
  const { data, error } = await supabase.auth.signInWithPassword(input.data);
  if (error) {
    if (error.status === 429) return fail('Try signing in again in a few minutes.', 429);
    if (!error.status || error.status >= 500) return fail('Pilot sign-in is unavailable.', 503);
    return fail('Check your email and password, then try again.', 401);
  }
  return reply({ email: data.user.email, isConfigured: true });
}

export async function DELETE(request: Request) {
  if (!isSameOrigin(request)) return fail('Request origin is not allowed.', 403);
  const supabase = await createSupabase();
  const result = await supabase?.auth.signOut({ scope: 'local' });
  if (result?.error) return fail('Could not sign out. Try again.', 503);
  return reply({ email: null, isConfigured: Boolean(supabase) });
}
