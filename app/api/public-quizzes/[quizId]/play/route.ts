import { createHash, randomBytes } from 'node:crypto';
import { cookies } from 'next/headers';
import { z } from 'zod';
import { attemptActionSchema } from '@/lib/ward-contract';
import { getDatabase } from '@/lib/server/database';
import { fail, isSameOrigin, readJson, reply } from '@/lib/server/http';
import { publicQuizPlay, PublicPlayError } from '@/lib/server/public-quiz-play';
import { createSupabase } from '@/lib/server/supabase';

type TContext = RouteContext<'/api/public-quizzes/[quizId]/play'>;
const start = z.object({ timed: z.boolean() }).strict();

async function handle(request: Request, context: TContext) {
  if (request.method !== 'GET' && !isSameOrigin(request)) return fail('Invalid request origin.', 403);
  const id = z.uuid().safeParse((await context.params).quizId);
  if (!id.success) return fail('Quiz not found.', 404);
  const database = getDatabase();
  if (!database) return fail('Public play is temporarily unavailable.', 503);
  const supabase = await createSupabase();
  const user = supabase && (await supabase.auth.getUser()).data.user;
  const cookieStore = await cookies();
  let token = cookieStore.get('public-play-session')?.value;
  if (!user && (!token || !/^[a-f0-9]{64}$/.test(token))) {
    if (request.method !== 'POST') return reply({ attempt: null });
    token = randomBytes(32).toString('hex');
    cookieStore.set('public-play-session', token, {
      httpOnly: true, secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax', path: '/', maxAge: 86400,
    });
  }
  const actorHash = createHash('sha256').update(user ? 'user:' + user.id : 'guest:' + token)
    .digest('hex');
  const body = request.method === 'GET' ? null : await readJson(request);
  const starting = start.safeParse(body);
  const changing = attemptActionSchema.safeParse(body);
  if (request.method === 'POST' && !starting.success
    || request.method === 'PATCH' && !changing.success) return fail('Invalid quiz action.', 400);
  try {
    const attempt = await publicQuizPlay(database, {
      quizId: id.data, actorHash, owner: user?.id ?? null,
    }, request.method === 'POST' && starting.success
      ? { type: 'start', timed: starting.data.timed }
      : request.method === 'PATCH' && changing.success
        ? { type: 'change', input: changing.data } : { type: 'read' });
    return reply({ attempt });
  } catch (error) {
    if (error instanceof PublicPlayError) return fail(error.message, error.status);
    return fail('Could not load public play. Try again.', 503);
  }
}

export const GET = handle;
export const POST = handle;
export const PATCH = handle;
