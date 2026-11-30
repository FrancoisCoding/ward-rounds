import { after } from 'next/server';
import { setTimeout } from 'node:timers/promises';
import { getDatabase } from './database';
import { processNextQuiz } from './quiz-worker';

type TQuizTarget = NonNullable<Parameters<typeof processNextQuiz>[0]['target']>;

export async function prepareQuizDispatch(target?: TQuizTarget) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  try {
    const database = getDatabase();
    if (!database) return null;
    if (target) {
      const { rowCount } = await database.query(`
        SELECT 1 FROM public.quiz_generation_jobs
        WHERE id = $1 AND owner_id = $2 AND study_set_id = $3
      `, [target.id, target.ownerId, target.setId]);
      if (!rowCount) return null;
    } else {
      await database.query('SELECT 1 FROM public.quiz_generation_jobs WHERE false');
    }
    return { database, apiKey };
  } catch {
    return null;
  }
}

export function dispatchQuiz(target: TQuizTarget,
  config: Awaited<ReturnType<typeof prepareQuizDispatch>>) {
  if (process.env.QUIZ_RUNNER === 'standalone') return true;
  if (!config) return false;

  after(async () => {
    try {
      const { database, apiKey } = config;
      const model = process.env.GEMINI_MODEL || 'gemini-flash-latest';
      for (let attempt = 0; attempt < 3; attempt += 1) {
        if (!await processNextQuiz({ database, apiKey, model, target })) return;
        const { rows: [retry] } = await database.query<{ delay: number }>(`
          SELECT greatest(0, ceil(extract(epoch FROM (available_at - now())) * 1000))::integer
            AS delay
          FROM public.quiz_generation_jobs
          WHERE id = $1 AND owner_id = $2 AND study_set_id = $3
            AND status = 'queued' AND attempts BETWEEN 1 AND 2
        `, [target.id, target.ownerId, target.setId]);
        if (!retry) return;
        await setTimeout(retry.delay);
      }
    } catch {
      console.error('The web quiz worker could not reach or query its database.');
    }
  });
  return true;
}
