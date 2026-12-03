import { cache } from 'react';
import { createSupabase } from './supabase';

/** Deduplicate verified page identity only within the current React server render pass. */
export const readPageSession = cache(async () => {
  const supabase = await createSupabase();
  const user = supabase ? (await supabase.auth.getUser()).data.user : null;
  return { supabase, user };
});
