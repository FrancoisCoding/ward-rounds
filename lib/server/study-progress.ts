import type { IDatabaseQuery } from './database-query';
import type { IStudyPlan, IStudyProgressRow } from '../study-plan';
import { readStudyEvidence, type IStudyEvidence } from './study-evidence';
import { WardPlayError } from './ward-play';

type TDatabase = IDatabaseQuery;

function summarize(evidence: IStudyEvidence[], key: 'topic' | 'skill') {
  const result = new Map<string, IStudyProgressRow>();
  for (const item of evidence) {
    const label = item[key];
    const row = result.get(label) ?? { label, practiced: 0, correct: 0 };
    row.practiced += 1;
    row.correct += item.accuracy / 100;
    if (item.accuracy > 0 && item.accuracy < 100) {
      row.partiallyCorrect = (row.partiallyCorrect ?? 0) + 1;
    }
    result.set(label, row);
  }
  return [...result.values()].sort((left, right) => right.practiced - right.correct
    - (left.practiced - left.correct) || left.label.localeCompare(right.label));
}

export async function readStudyPlan(database: TDatabase, owner: string, setId: string,
  today: string): Promise<IStudyPlan> {
  const { rows: [set] } = await database.query<{ title: string; exam_date: string | null }>(
    'SELECT title, exam_date::text FROM public.study_sets WHERE id=$1 AND owner_id=$2',
    [setId, owner],
  );
  if (!set) throw new WardPlayError('Study set not found.', 404);

  const quizEvidence = await readStudyEvidence(database, owner, setId);
  const scenarioEvidence = await database.query<IStudyEvidence & { activity_id: string }>(`
    WITH latest AS (SELECT DISTINCT ON (attempt.activity_id,attempt.case_id)
      attempt.id,attempt.activity_id,attempt.snapshot,attempt.answers,attempt.completed_at
      FROM scenario_attempts attempt JOIN study_activities activity ON activity.id=attempt.activity_id
      WHERE attempt.owner_id=$1 AND activity.owner_id=$1 AND activity.study_set_id=$2
        AND attempt.completed_at IS NOT NULL
      ORDER BY attempt.activity_id,attempt.case_id,attempt.completed_at DESC,attempt.id DESC)
    SELECT activity_id,activity_id::text AS quiz_id,question->>'id' AS question_id,
      question->>'topic' AS topic,
      (ARRAY['Priority action','Diagnosis','Continued care'])[item.ordinality::int] AS skill,
      (answers->(item.ordinality::int-1)->>'accuracyPoints')::float AS accuracy,
      (answers->(item.ordinality::int-1)->>'accuracyPoints')::float=100 AS is_correct
    FROM latest CROSS JOIN LATERAL jsonb_array_elements(snapshot->'questions')
      WITH ORDINALITY AS item(question,ordinality) LIMIT 240`, [owner, setId]);
  const evidence = [...quizEvidence, ...scenarioEvidence.rows];
  const topics = summarize(evidence, 'topic');
  const start = Date.parse(today);
  const days = set.exam_date ? Math.max(0, Math.floor(
    (Date.parse(set.exam_date) - start) / 86_400_000,
  ) - 1) : 0;
  const priorities = topics.filter(item => item.correct < item.practiced).slice(0, 4);
  const tasks: IStudyPlan['tasks'] = priorities.map((item, index) => ({
    title: 'Practice ' + item.label,
    description: evidence.filter(row => row.topic === item.label && !row.is_correct).length
      + ' questions to review from your latest attempts.',
    quizId: quizEvidence.find(row => row.topic === item.label && !row.is_correct)?.quiz_id ?? null,
    ...(scenarioEvidence.rows.find(row => row.topic === item.label && !row.is_correct)
      ? { activityId: scenarioEvidence.rows.find(row => row.topic === item.label && !row.is_correct)?.activity_id } : {}),
    date: set.exam_date ? new Date(start + Math.floor(index * days
      / Math.max(1, priorities.length - 1)) * 86_400_000).toISOString().slice(0, 10) : null,
  }));

  if (!tasks.length) {
    const quizId = quizEvidence[0]?.quiz_id ?? null;
    const activityId = scenarioEvidence.rows[0]?.activity_id;
    tasks.push({
      title: quizId ? 'Keep your recall active' : 'Complete your first practice ward',
      description: quizId ? 'Replay a quiz to check that the concepts still stick.'
        : 'Finish a saved ward to see which topics and skills to practice next.',
      quizId,
      ...(activityId ? { activityId } : {}),
      date: set.exam_date ? today : null,
    });
  }

  const vocabulary = await database.query<{ id: string; title: string; due: number }>(`
    SELECT activity.id,activity.title,count(*)::int AS due
    FROM study_activities activity JOIN vocabulary_cards card ON card.activity_id=activity.id
    LEFT JOIN vocabulary_preferences prefs ON prefs.owner_id=activity.owner_id
    WHERE activity.owner_id=$1 AND card.owner_id=$1 AND activity.study_set_id=$2
      AND activity.status='completed' AND NOT card.is_suspended AND card.schedule IS NOT NULL
      AND card.due_at<=now() AND card.buried_day IS DISTINCT FROM
        to_char(now() AT TIME ZONE coalesce(prefs.timezone,'UTC'),'YYYY-MM-DD')
    GROUP BY activity.id,activity.title ORDER BY due DESC,activity.id LIMIT 3`, [owner, setId]);
  tasks.push(...vocabulary.rows.map(deck => ({ title: 'Review vocabulary: ' + deck.title,
    description: deck.due + ' due cards. Recall ratings are self-assessed and do not affect quiz accuracy.',
    quizId: null, activityId: deck.id, date: today })));

  return { title: set.title, examDate: set.exam_date, topics,
    skills: summarize(evidence, 'skill'), tasks };
}

export async function updateExamDate(database: TDatabase, owner: string, setId: string,
  date: string | null) {
  const { rowCount } = await database.query(
    'UPDATE public.study_sets SET exam_date=$3 WHERE id=$1 AND owner_id=$2',
    [setId, owner, date],
  );
  if (!rowCount) throw new WardPlayError('Study set not found.', 404);
}
