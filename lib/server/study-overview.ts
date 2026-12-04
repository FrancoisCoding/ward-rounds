import { studyOverviewSchema, type TStudyOverview } from '../study-overview';
import type { IDatabaseQuery } from './database-query';
import { WardPlayError } from './ward-play';

/** Project saved work into an owner-scoped overview without disclosing marks or changing study state. */
export async function readStudyOverview(
  database: IDatabaseQuery,
  owner: string,
  setId: string,
  now = new Date(),
): Promise<TStudyOverview> {
  const {
    rows: [set],
  } = await database.query<{ hasMaterials: boolean }>(
    `
    SELECT EXISTS(SELECT 1 FROM public.study_sources source
      WHERE source.study_set_id=study.id AND source.owner_id=$2) AS "hasMaterials"
    FROM public.study_sets study WHERE study.id=$1 AND study.owner_id=$2
  `,
    [setId, owner],
  );
  if (!set) throw new WardPlayError('Study set not found.', 404);
  const [active, due, ready, recent] = await Promise.all([
    database.query<{
      id: string;
      title: string;
      quizId: string;
      answeredQuestions: number;
      questionCount: number;
      revision: number;
      startedAt: Date;
    }>(
      `
      SELECT attempt.id,quiz.quiz->>'title' AS title,quiz.id AS "quizId",
        jsonb_array_length(attempt.answers) AS "answeredQuestions",
        attempt.question_count AS "questionCount",attempt.quiz_revision AS revision,
        attempt.started_at AS "startedAt"
      FROM public.quiz_attempts attempt JOIN public.quiz_generation_jobs quiz
        ON quiz.id=attempt.quiz_id AND quiz.owner_id=attempt.owner_id
      WHERE attempt.owner_id=$1 AND quiz.owner_id=$1 AND quiz.study_set_id=$2
        AND quiz.status='completed' AND attempt.completed_at IS NULL
      ORDER BY attempt.started_at DESC,attempt.id LIMIT 1
    `,
      [owner, setId],
    ),
    database.query<{ id: string; title: string; due: number }>(
      `
      SELECT activity.id,activity.title,count(*)::int AS due
      FROM public.study_activities activity JOIN public.vocabulary_cards card
        ON card.activity_id=activity.id AND card.owner_id=activity.owner_id
      LEFT JOIN public.vocabulary_preferences prefs ON prefs.owner_id=activity.owner_id
      WHERE activity.owner_id=$1 AND activity.study_set_id=$2 AND activity.kind='vocabulary'
        AND activity.status='completed' AND NOT card.is_suspended AND card.schedule IS NOT NULL
        AND card.due_at<=$3 AND card.buried_day IS DISTINCT FROM
          to_char($3::timestamptz AT TIME ZONE coalesce(prefs.timezone,'UTC'),'YYYY-MM-DD')
      GROUP BY activity.id,activity.title ORDER BY min(card.due_at),activity.id LIMIT 3
    `,
      [owner, setId, now],
    ),
    database.query<{ id: string; title: string }>(
      `
      SELECT id,quiz->>'title' AS title FROM public.quiz_generation_jobs
      WHERE owner_id=$1 AND study_set_id=$2 AND status='completed'
      ORDER BY created_at DESC,id LIMIT 1
    `,
      [owner, setId],
    ),
    database.query<{
      id: string;
      title: string;
      kind: 'quiz' | 'vocabulary' | 'source';
      createdAt: Date;
    }>(
      `
      SELECT id,title,kind,"createdAt" FROM (
        SELECT id,quiz->>'title' AS title,'quiz'::text AS kind,created_at AS "createdAt"
        FROM public.quiz_generation_jobs WHERE owner_id=$1 AND study_set_id=$2 AND status='completed'
        UNION ALL
        SELECT id,title,'vocabulary'::text,created_at FROM public.study_activities
        WHERE owner_id=$1 AND study_set_id=$2 AND kind='vocabulary' AND status='completed'
        UNION ALL
        SELECT id,title,'source'::text,created_at FROM public.study_sources
        WHERE owner_id=$1 AND study_set_id=$2
      ) work ORDER BY "createdAt" DESC,kind,id LIMIT 5
    `,
      [owner, setId],
    ),
  ]);
  const resume = active.rows[0];
  return studyOverviewSchema.parse({
    hasMaterials: set.hasMaterials,
    resume: resume ? { ...resume, startedAt: new Date(resume.startedAt).toISOString() } : null,
    dueDecks: due.rows,
    readyQuiz: ready.rows[0] ?? null,
    recent: recent.rows.map((row) => ({
      ...row,
      createdAt: new Date(row.createdAt).toISOString(),
    })),
  });
}
