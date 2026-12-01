import type { IDatabaseQuery } from './database-query';
import { WardPlayError } from './ward-play';

type TDatabase = IDatabaseQuery;

export async function readQuizHighlights(database: TDatabase, owner: string, quizId: string) {
  const { rows } = await database.query<{ question_id: string; excerpt: string }>(`
    SELECT question_id, excerpt FROM public.quiz_highlights
    WHERE owner_id = $1 AND quiz_id = $2 ORDER BY created_at LIMIT 400
  `, [owner, quizId]);
  return rows.map(row => ({ questionId: row.question_id, excerpt: row.excerpt }));
}

export async function changeQuizHighlight(database: TDatabase, owner: string, quizId: string,
  questionId: string, excerpt: string, remove: boolean) {
  if (remove) {
    await database.query(`
      DELETE FROM public.quiz_highlights WHERE owner_id=$1 AND quiz_id=$2
        AND question_id=$3 AND excerpt=$4
    `, [owner, quizId, questionId, excerpt]);
    return;
  }

  const { rows } = await database.query<{ valid: boolean }>(`
    WITH matches AS (
      SELECT 1 FROM public.quiz_generation_jobs AS job
      CROSS JOIN LATERAL jsonb_array_elements(job.quiz->'questions') AS question
      WHERE job.owner_id=$1 AND job.id=$2 AND job.status='completed'
        AND question->>'id'=$3 AND position($4 in question->>'rationale') > 0
    ), saved AS (
      INSERT INTO public.quiz_highlights(owner_id,quiz_id,question_id,excerpt,slot)
      SELECT $1,$2,$3,$4,candidate FROM matches
      CROSS JOIN LATERAL (
        SELECT candidate FROM generate_series(1,5) AS candidate
        WHERE NOT EXISTS (SELECT 1 FROM public.quiz_highlights
          WHERE owner_id=$1 AND quiz_id=$2 AND question_id=$3 AND slot=candidate)
        ORDER BY candidate LIMIT 1
      ) AS free_slot
      ON CONFLICT DO NOTHING
    )
    SELECT EXISTS (SELECT FROM matches) AS valid
  `, [owner, quizId, questionId, excerpt]);
  if (!rows[0].valid) throw new WardPlayError('Choose an excerpt from this rationale.', 422);
}
