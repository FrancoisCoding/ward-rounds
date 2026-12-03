import type { Pool } from 'pg';
import { after } from 'next/server';
import { createSupabase } from './supabase';
import { getDatabase } from './database';
import { fail } from './http';
import { ActivityError } from './activity-store';
import { drainActivity } from './activity-worker';

/** Authenticate every private activity boundary and return safe failures. */
export async function withActivityAccount(
  handle: (database: Pool, owner: string) => Promise<Response>,
) {
  const supabase = await createSupabase();
  const user = supabase && (await supabase.auth.getUser()).data.user;
  if (!user) return fail('Sign in first.', 401);
  try {
    const database = getDatabase();
    if (!database) return fail('Study activities are temporarily unavailable.', 503);
    return await handle(database, user.id);
  } catch (error) {
    return error instanceof ActivityError
      ? fail(error.message, error.status)
      : fail('Could not save or load this activity. Retry without losing your draft.', 503);
  }
}

/** Resume queued source batches after the response; leases prevent duplicate work. */
export function dispatchActivity(database: Pool, owner: string, id: string) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (process.env.QUIZ_RUNNER === 'standalone' || !apiKey) return;
  after(async () => {
    try {
      await drainActivity({
        database,
        apiKey,
        model: process.env.GEMINI_MODEL || 'gemini-flash-latest',
        target: { id, owner },
      });
    } catch {
      /* The saved lease permits recovery on the next poll or worker pass. */
    }
  });
}
