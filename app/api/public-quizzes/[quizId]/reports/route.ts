import { createHash, randomBytes } from 'node:crypto';
import { cookies } from 'next/headers';
import { z } from 'zod';
import { quizReportInputSchema } from '@/lib/quiz-reports';
import { getDatabase } from '@/lib/server/database';
import { fail, isSameOrigin, readJson, reply } from '@/lib/server/http';
import { createSupabase } from '@/lib/server/supabase';

export async function POST(request: Request,
  context: RouteContext<'/api/public-quizzes/[quizId]/reports'>) {
  if (!isSameOrigin(request)) return fail('Invalid request origin.', 403);
  const quizId = z.uuid().safeParse((await context.params).quizId);
  if (!quizId.success) return fail('Quiz not found.', 404);
  const input = quizReportInputSchema.safeParse(await readJson(request, 16384));
  if (!input.success) return fail('Choose a reason and explain your report.', 400);
  const database = getDatabase();
  if (!database) return fail('Reporting is temporarily unavailable.', 503);
  const supabase = await createSupabase();
  const user = supabase && (await supabase.auth.getUser()).data.user;
  const jar = await cookies();
  let visitor = jar.get('quiz-report-session')?.value;
  if (!user && (!visitor || !/^[a-f0-9]{64}$/.test(visitor))) {
    visitor = randomBytes(32).toString('hex');
    jar.set('quiz-report-session', visitor, {
      httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production',
      path: '/', maxAge: 86400,
    });
  }
  const hash = createHash('sha256').update(user ? 'user:' + user.id : 'guest:' + visitor).digest('hex');
  try {
    await database.query('SELECT public.submit_public_quiz_report($1,$2,$3,$4,$5,$6,$7)', [
      input.data.id, quizId.data, input.data.commentId, input.data.category, input.data.detail,
      hash, user?.id ?? null,
    ]);
    return reply({ saved: true });
  } catch (error) {
    const code = error instanceof Error && 'code' in error ? error.code : null;
    if (code === 'P0002') return fail('The quiz or comment is no longer public.', 404);
    if (code === 'PT409') return fail('This report changed. Reload before submitting again.', 409);
    if (code === 'PT429') return fail('Try again after a short break.', 429);
    return fail('Could not submit your report. Your draft is still available.', 503);
  }
}
