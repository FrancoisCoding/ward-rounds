import type { Pool } from 'pg';
import { getDatabase } from './database';
import { fail } from './http';
import { createSupabase } from './supabase';
import { WardPlayError } from './ward-play';

export async function withWardAccount(
  run: (database: Pool, owner: string) => Promise<Response>,
) {
  const supabase = await createSupabase();
  const { data } = supabase ? await supabase.auth.getUser() : { data: { user: null } };
  if (!data.user) return fail('Sign in first.', 401);
  try {
    const database = getDatabase();
    if (!database) return fail('Saved ward play is unavailable.', 503);
    return await run(database, data.user.id);
  } catch (error) {
    if (error instanceof WardPlayError) return fail(error.message, error.status);
    return fail('Could not reach saved ward play. Try again.', 503);
  }
}
