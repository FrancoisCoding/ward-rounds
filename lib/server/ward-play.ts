import { randomUUID } from 'node:crypto';
import type { Pool } from 'pg';
import type { IGeneratedQuiz, IQuizQuestion, TDifficulty } from '../quiz-contract';
import {
  MAX_WARD_QUESTIONS, WARD_PASS_SCORE, type IAttemptView, type ISavedAnswer,
  type IWardMap, type IWardScoreboard,
} from '../ward-contract';
import { scoreSelectedAnswer } from '../solo-scoring';

type TDatabase = Pick<Pool, 'query'>;

interface IAttemptRow {
  id: string;
  quiz_id: string;
  ward_index: number;
  question_start: number;
  question_count: number;
  cursor: number;
  timed: boolean;
  answers: ISavedAnswer[];
  started_at: Date;
  question_started_at: Date | null;
  read_at: Date;
  completed_at: Date | null;
  score: number | null;
  scoring_version: number;
  points_total: number | null;
}

export type TAttemptAction =
  | { action: 'answer'; questionId: string; choiceIds: string[]; response: string }
  | { action: 'advance'; questionId: string };

export class WardPlayError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

const attemptFields = 'id,quiz_id,ward_index,question_start,question_count,cursor,timed,started_at,'
  + 'answers,question_started_at,completed_at,score,scoring_version,points_total,'
  + 'clock_timestamp() as read_at';

function groupWards(questions: IQuizQuestion[]) {
  const wards: { title: string; start: number; count: number; scoredCount: number }[] = [];
  for (const [index, question] of questions.entries()) {
    const current = wards.at(-1);
    const isScored = Number(question.format !== 'short_response');
    if (current && current.title === question.topic && current.count < MAX_WARD_QUESTIONS) {
      current.count += 1;
      current.scoredCount += isScored;
    } else {
      wards.push({ title: question.topic, start: index, count: 1, scoredCount: isScored });
    }
  }
  return wards;
}

async function loadQuiz(database: TDatabase, owner: string, id: string) {
  const result = await database.query<{ quiz: IGeneratedQuiz; difficulty: TDifficulty }>(`
    select quiz, difficulty from public.quiz_generation_jobs
    where owner_id = $1 and id = $2 and status = 'completed'
  `, [owner, id]);
  if (!result.rows[0]?.quiz) throw new WardPlayError('Quiz not found.', 404);
  return result.rows[0];
}

export async function getWardMap(database: TDatabase, owner: string,
  quizId: string): Promise<IWardMap> {
  const { quiz, difficulty } = await loadQuiz(database, owner, quizId);
  const { rows } = await database.query<{
    ward_index: number; best_score: number | null; active_id: string | null; has_finished: boolean;
  }>(`
    select ward_index, max(score) as best_score,
      bool_or(completed_at is not null) as has_finished,
      max(id::text) filter (where completed_at is null) as active_id
    from public.quiz_attempts where owner_id = $1 and quiz_id = $2 group by ward_index
  `, [owner, quizId]);
  const marks = new Map(rows.map(row => [row.ward_index, row]));
  const wards = groupWards(quiz.questions);
  return {
    title: quiz.title,
    difficulty,
    wards: wards.map((ward, index) => ({
      title: ward.title,
      index,
      questionCount: ward.count,
      scoredQuestionCount: ward.scoredCount,
      isUnlocked: index === 0 || (wards[index - 1].scoredCount === 0
        ? marks.get(index - 1)?.has_finished === true
        : (marks.get(index - 1)?.best_score ?? -1) >= WARD_PASS_SCORE),
      hasFinished: marks.get(index)?.has_finished ?? false,
      bestScore: marks.get(index)?.best_score ?? null,
      activeAttemptId: marks.get(index)?.active_id ?? null,
    })),
  };
}

export async function getWardScoreboard(database: TDatabase, owner: string, quizId: string,
  wardIndex: number, page = 0): Promise<IWardScoreboard> {
  const { quiz } = await loadQuiz(database, owner, quizId);
  if (!groupWards(quiz.questions)[wardIndex]) throw new WardPlayError('Ward not found.', 404);
  const { rows } = await database.query<{
    id: string; score: number | null; points_total: number | null; completed_at: Date;
    best_points: number | null;
  }>(`
    select id, score, points_total, completed_at, max(points_total) over() as best_points
    from public.quiz_attempts
    where owner_id = $1 and quiz_id = $2 and ward_index = $3 and completed_at is not null
    order by completed_at desc, id
    limit 6 offset $4
  `, [owner, quizId, wardIndex, page * 5]);
  return {
    bestPoints: rows[0]?.best_points ?? null,
    hasOlderAttempts: rows.length > 5,
    recentAttempts: rows.slice(0, 5).map(row => ({
      id: row.id,
      accuracy: row.score,
      points: row.points_total,
      completedAt: new Date(row.completed_at).toISOString(),
    })),
  };
}

export async function startWard(database: TDatabase, owner: string, quizId: string,
  wardIndex: number, timed: boolean, requestId: string = randomUUID()) {
  const { quiz } = await loadQuiz(database, owner, quizId);
  const wards = groupWards(quiz.questions);
  const ward = wards[wardIndex];
  if (!ward) throw new WardPlayError('Ward not found.', 404);
  if (wardIndex > 0) {
    const prior = await database.query(`
      select 1 from public.quiz_attempts
      where owner_id = $1 and quiz_id = $2 and ward_index = $3 and completed_at is not null
        and (score >= $4 or $5::boolean)
      limit 1
    `, [owner, quizId, wardIndex - 1, WARD_PASS_SCORE, wards[wardIndex - 1].scoredCount === 0]);
    if (!prior.rows.length) throw new WardPlayError('Clear the previous ward first.', 409);
  }
  const { rows } = await database.query<{ id: string }>(
    'select public.open_quiz_attempt($1, $2, $3, $4, $5, $6, $7, 1::smallint) as id',
    [requestId, quizId, owner, wardIndex, ward.start, ward.count, timed],
  );
  return rows[0].id;
}

async function readAttempt(database: TDatabase, owner: string, id: string) {
  const { rows } = await database.query<IAttemptRow>(`
    select ${attemptFields} from public.quiz_attempts where owner_id = $1 and id = $2
  `, [owner, id]);
  if (!rows[0]) throw new WardPlayError('Saved attempt not found.', 404);
  return rows[0];
}

function currentQuestion(attempt: IAttemptRow, quiz: IGeneratedQuiz) {
  const question = quiz.questions[attempt.question_start + attempt.cursor];
  if (!question) throw new WardPlayError('Question not found for this revision.', 409);
  return question;
}

function wardTotals(attempt: IAttemptRow, quiz: IGeneratedQuiz) {
  const totals = { scoredQuestionCount: 0, accuracyPoints: 0, speedPoints: 0 };
  for (let index = 0; index < attempt.question_count; index += 1) {
    const question = quiz.questions[attempt.question_start + index];
    const answer = attempt.answers[index];
    const previouslyGraded = attempt.scoring_version === 0 && answer?.rubric?.length;
    if (!question || (question.format === 'short_response' && !previouslyGraded)) continue;
    totals.scoredQuestionCount += 1;
    totals.accuracyPoints += answer?.score ?? 0;
    totals.speedPoints += answer?.speedPoints ?? 0;
  }
  return totals;
}

function projectAttempt(attempt: IAttemptRow, quiz: IGeneratedQuiz): IAttemptView {
  const { id, prompt, topic, choices, format, correctChoiceIds, rationale, tip, citations, rubric } =
    currentQuestion(attempt, quiz);
  const answer = attempt.answers[attempt.cursor];
  const totals = wardTotals(attempt, quiz);
  const usesSpeedPoints = attempt.scoring_version === 1;
  const clockStart = attempt.question_started_at ?? (!usesSpeedPoints && attempt.timed
    ? attempt.started_at : null);
  const previousGrade = !usesSpeedPoints && format === 'short_response' && answer?.rubric?.length
    ? answer.rubric : undefined;
  return {
    id: attempt.id,
    quizId: attempt.quiz_id,
    wardIndex: attempt.ward_index,
    title: topic,
    cursor: attempt.cursor,
    questionCount: attempt.question_count,
    questionStartedAt: clockStart ? new Date(clockStart).toISOString() : null,
    questionElapsedMs: clockStart
      ? Math.max(0, new Date(attempt.read_at).getTime() - new Date(clockStart).getTime()) : null,
    completedAt: attempt.completed_at ? new Date(attempt.completed_at).toISOString() : null,
    score: attempt.score,
    ...totals,
    usesSpeedPoints,
    totalPoints: usesSpeedPoints && totals.scoredQuestionCount > 0
      ? (attempt.points_total ?? totals.accuracyPoints + totals.speedPoints) : null,
    question: { id, prompt, topic, choices, format },
    feedback: answer ? {
      questionId: answer.questionId, choiceIds: answer.choiceIds, response: answer.response,
      score: answer.score,
      speedPoints: answer.speedPoints, elapsedMs: answer.elapsedMs,
      correctChoiceIds, rationale, tip, citations, rubric, previousGrade,
    } : null,
  };
}

async function presentAttempt(database: TDatabase, owner: string, attempt: IAttemptRow,
  quiz: IGeneratedQuiz) {
  if (attempt.scoring_version === 1 && !attempt.question_started_at && !attempt.completed_at
    && !attempt.answers[attempt.cursor] && currentQuestion(attempt, quiz).format !== 'short_response') {
    const { rows } = await database.query<IAttemptRow>(`
      update public.quiz_attempts set question_started_at = clock_timestamp()
      where owner_id = $1 and id = $2 and cursor = $3 and completed_at is null
        and question_started_at is null and jsonb_array_length(answers) = cursor
      returning ${attemptFields}
    `, [owner, attempt.id, attempt.cursor]);
    return projectAttempt(rows[0] ?? await readAttempt(database, owner, attempt.id), quiz);
  }
  return projectAttempt(attempt, quiz);
}

export async function getAttempt(database: TDatabase, owner: string, id: string,
  expectedQuizId?: string) {
  const attempt = await readAttempt(database, owner, id);
  if (expectedQuizId && attempt.quiz_id !== expectedQuizId) {
    throw new WardPlayError('This attempt belongs to another quiz.', 404);
  }
  const { quiz } = await loadQuiz(database, owner, attempt.quiz_id);
  return presentAttempt(database, owner, attempt, quiz);
}

export async function changeAttempt(database: TDatabase, owner: string, id: string,
  input: TAttemptAction,
  submittedAt?: Date,
) {
  const attempt = await readAttempt(database, owner, id);
  const { quiz } = await loadQuiz(database, owner, attempt.quiz_id);
  const question = currentQuestion(attempt, quiz);
  if (attempt.completed_at) return projectAttempt(attempt, quiz);
  if (question.id !== input.questionId) {
    if (input.action === 'advance' && attempt.answers.some(answer =>
      answer.questionId === input.questionId)) return presentAttempt(database, owner, attempt, quiz);
    throw new WardPlayError('This ward advanced on another device. Reloaded your progress.', 409);
  }
  const previous = attempt.answers[attempt.cursor];

  if (input.action === 'advance') {
    if (!previous) throw new WardPlayError('Submit an answer first.', 409);
    const isLast = attempt.cursor === attempt.question_count - 1;
    const { accuracyPoints, scoredQuestionCount, speedPoints } = wardTotals(attempt, quiz);
    const score = scoredQuestionCount > 0 ? Math.floor(accuracyPoints / scoredQuestionCount * 100
      + 1e-7) / 100 : null;
    const points = attempt.scoring_version === 1 && score !== null
      ? accuracyPoints + speedPoints : null;
    await database.query(`
      update public.quiz_attempts set cursor = case when $4 then cursor else cursor + 1 end,
        score = case when $4 then $5::double precision else null end,
        points_total = case when $4 then $6::integer else null end,
        question_started_at = case when $4 then question_started_at else null end,
        completed_at = case when $4 then now() else null end
      where owner_id = $1 and id = $2 and cursor = $3 and completed_at is null
        and jsonb_array_length(answers) = cursor + 1
    `, [owner, id, attempt.cursor, isLast, score, points]);
  } else if (!previous) {
    let score = 0;
    let speedPoints = 0;
    let elapsedMs: number | null = null;
    if (question.format === 'short_response') {
      if (!input.response.trim() || input.choiceIds.length) {
        throw new WardPlayError('Enter a short response.', 400);
      }
    } else {
      const choices = new Set(input.choiceIds);
      if (input.response || choices.size === 0 || choices.size !== input.choiceIds.length
        || (question.format === 'multiple_choice' && choices.size !== 1)
        || input.choiceIds.some(choice => !question.choices.some(item => item.id === choice))) {
        throw new WardPlayError('Choose a valid answer.', 400);
      }
      if (attempt.scoring_version === 1) {
        if (!attempt.question_started_at) {
          throw new WardPlayError('Open the question before submitting an answer.', 409);
        }
        elapsedMs = (submittedAt ?? new Date(attempt.read_at)).getTime()
          - new Date(attempt.question_started_at).getTime();
        if (elapsedMs < 0) throw new WardPlayError('Open the question and try again.', 409);
      }
      const points = scoreSelectedAnswer(question.format, input.choiceIds,
        question.correctChoiceIds, elapsedMs);
      score = points.accuracyPoints;
      speedPoints = points.speedPoints;
    }
    const answer: ISavedAnswer = {
      questionId: question.id, choiceIds: input.choiceIds, response: input.response,
      score, speedPoints, elapsedMs, isReview: question.format === 'short_response',
    };
    await database.query(`
      update public.quiz_attempts set answers = answers || $4::jsonb,
        grading_token = null, grading_expires_at = null
      where owner_id = $1 and id = $2 and cursor = $3 and completed_at is null
        and jsonb_array_length(answers) = cursor
    `, [owner, id, attempt.cursor, JSON.stringify([answer])]);
  }

  return presentAttempt(database, owner, await readAttempt(database, owner, id), quiz);
}
