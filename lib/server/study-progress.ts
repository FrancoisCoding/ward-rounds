import type { Pool } from 'pg';
import type { IStudyPlan, IStudyProgressRow } from '../study-plan';
import { readStudyEvidence, type IStudyEvidence } from './study-evidence';
import { WardPlayError } from './ward-play';

type TDatabase = Pick<Pool, 'query'>;

function summarize(evidence: IStudyEvidence[], key: 'topic' | 'skill') {
  const result = new Map<string, IStudyProgressRow>();
  for (const item of evidence) {
    const label = item[key];
    const row = result.get(label) ?? { label, practiced: 0, correct: 0 };
    row.practiced += 1;
    row.correct += Number(item.is_correct);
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

  const evidence = await readStudyEvidence(database, owner, setId);
  const topics = summarize(evidence, 'topic');
  const start = Date.parse(today);
  const days = set.exam_date ? Math.max(0, Math.floor(
    (Date.parse(set.exam_date) - start) / 86_400_000,
  ) - 1) : 0;
  const priorities = topics.filter(item => item.correct < item.practiced).slice(0, 4);
  const tasks = priorities.map((item, index) => ({
    title: 'Practice ' + item.label,
    description: (item.practiced - item.correct) + ' missed questions in your latest attempts.',
    quizId: evidence.find(row => row.topic === item.label && !row.is_correct)?.quiz_id ?? null,
    date: set.exam_date ? new Date(start + Math.floor(index * days
      / Math.max(1, priorities.length - 1)) * 86_400_000).toISOString().slice(0, 10) : null,
  }));

  if (!tasks.length) {
    const quizId = evidence[0]?.quiz_id ?? null;
    tasks.push({
      title: quizId ? 'Keep your recall active' : 'Complete your first practice ward',
      description: quizId ? 'Replay a quiz to check that the concepts still stick.'
        : 'Finish a saved ward to see which topics and skills to practice next.',
      quizId,
      date: set.exam_date ? today : null,
    });
  }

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
