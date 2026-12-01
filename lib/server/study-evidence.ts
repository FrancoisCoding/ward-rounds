import type { Pool } from 'pg';

type TDatabase = Pick<Pool, 'query'>;

export interface IStudyEvidence {
  quiz_id: string;
  question_id: string;
  topic: string;
  skill: string;
  is_correct: boolean;
}

export async function readStudyEvidence(database: TDatabase, owner: string, setId: string,
  quizId?: string) {
  const { rows } = await database.query<IStudyEvidence>(`
    WITH recent_attempts AS (
      SELECT attempt.id, attempt.quiz_id, attempt.answers, attempt.completed_at, job.quiz
      FROM public.quiz_attempts AS attempt
      JOIN public.quiz_generation_jobs AS job ON job.id = attempt.quiz_id
        AND job.owner_id = attempt.owner_id
      WHERE attempt.owner_id = $1 AND job.study_set_id = $2 AND attempt.completed_at IS NOT NULL
        AND ($3::uuid IS NULL OR job.id = $3)
      ORDER BY attempt.completed_at DESC, attempt.id
      LIMIT 80
    ), latest AS (
      SELECT DISTINCT ON (
        coalesce(attempt.quiz->>'progressOriginQuizId', attempt.quiz_id::text), answer->>'questionId'
      ) attempt.quiz_id,
        answer->>'questionId' AS question_id, question->>'topic' AS topic,
        question->>'skill' AS skill, (answer->>'score')::numeric = 100 AS is_correct,
        attempt.completed_at
      FROM recent_attempts AS attempt
      CROSS JOIN LATERAL jsonb_array_elements(attempt.answers) AS answer
      JOIN LATERAL jsonb_array_elements(attempt.quiz->'questions') AS question
        ON question->>'id' = answer->>'questionId'
      WHERE question->>'format' <> 'short_response' AND answer ? 'score'
      ORDER BY coalesce(attempt.quiz->>'progressOriginQuizId', attempt.quiz_id::text),
        answer->>'questionId', attempt.completed_at DESC, attempt.id
    )
    SELECT * FROM latest ORDER BY completed_at DESC, quiz_id, question_id
  `, [owner, setId, quizId ?? null]);
  return rows;
}
