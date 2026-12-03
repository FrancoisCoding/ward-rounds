import {
  historyQuizSchema,
  progressHistorySchema,
  type THistoryFilters,
  type TProgressHistory,
  type THistoryCohort,
} from '../progress-history';
import type { IDatabaseQuery } from './database-query';
import { WardPlayError } from './ward-play';

interface IHistoryRow {
  id: string;
  completed_at: Date;
  score: number;
  points_total: number | null;
  quiz_revision: number;
  question_start: number;
  question_count: number;
  timed: boolean;
  scoring_version: 0 | 1;
}

/** Read every authorized scored completion in a server-clock window, keeping grading cohorts apart. */
export async function readProgressHistory(
  database: IDatabaseQuery,
  owner: string,
  setId: string,
  filters: THistoryFilters,
  now = new Date(),
): Promise<TProgressHistory> {
  const set = await database.query<{ id: string }>(
    'SELECT id FROM public.study_sets WHERE id=$1 AND owner_id=$2',
    [setId, owner],
  );
  if (!set.rows.length) throw new WardPlayError('Study set not found.', 404);
  const catalog = await database.query<{
    id: string;
    title: string;
    difficulty: 'easy' | 'medium' | 'hard';
    currentRevision: number;
  }>(
    `
    SELECT id,quiz->>'title' AS title,difficulty,current_revision AS "currentRevision"
    FROM public.quiz_generation_jobs
    WHERE study_set_id=$1 AND owner_id=$2 AND status='completed'
    ORDER BY created_at DESC,id
  `,
    [setId, owner],
  );
  const quizzes = historyQuizSchema.array().parse(catalog.rows);
  const selectedQuizId = filters.quizId ?? quizzes[0]?.id ?? null;
  if (selectedQuizId && !quizzes.some((quiz) => quiz.id === selectedQuizId)) {
    throw new WardPlayError('Quiz not found in this study set.', 404);
  }
  const from = new Date(now.getTime() - filters.days * 86_400_000);
  const response: TProgressHistory = {
    days: filters.days,
    from: from.toISOString(),
    to: now.toISOString(),
    quizzes,
    selectedQuizId,
    cohorts: [],
  };
  if (!selectedQuizId) return progressHistorySchema.parse(response);
  const { rows } = await database.query<IHistoryRow>(
    `
    SELECT attempt.id,attempt.completed_at,attempt.score,attempt.points_total,
      attempt.quiz_revision,attempt.question_start,attempt.question_count,
      attempt.timed,attempt.scoring_version
    FROM public.quiz_attempts AS attempt
    JOIN public.quiz_generation_jobs AS quiz ON quiz.id=attempt.quiz_id AND quiz.owner_id=attempt.owner_id
    WHERE attempt.owner_id=$1 AND quiz.owner_id=$1 AND quiz.study_set_id=$2 AND quiz.id=$3
      AND attempt.completed_at >= $4 AND attempt.completed_at <= $5
      AND attempt.score IS NOT NULL
    ORDER BY attempt.completed_at,attempt.id
  `,
    [owner, setId, selectedQuizId, from, now],
  );
  const cohorts = new Map<string, THistoryCohort>();
  for (const row of rows) {
    const key = [
      row.quiz_revision,
      row.question_start,
      row.question_count,
      Number(row.timed),
      row.scoring_version,
    ].join(':');
    const cohort = cohorts.get(key) ?? {
      key,
      revision: row.quiz_revision,
      questionStart: row.question_start,
      questionCount: row.question_count,
      timed: row.timed,
      scoringVersion: row.scoring_version,
      results: [],
    };
    cohort.results.push({
      id: row.id,
      completedAt: new Date(row.completed_at).toISOString(),
      accuracy: row.score,
      points: row.points_total,
    });
    cohorts.set(key, cohort);
  }
  response.cohorts = [...cohorts.values()].sort(
    (left, right) =>
      right.revision - left.revision ||
      left.questionStart - right.questionStart ||
      left.questionCount - right.questionCount ||
      Number(right.timed) - Number(left.timed) ||
      right.scoringVersion - left.scoringVersion,
  );
  return progressHistorySchema.parse(response);
}
