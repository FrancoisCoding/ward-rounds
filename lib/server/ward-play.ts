import { randomUUID } from 'node:crypto';
import type { Pool } from 'pg';
import type { IGeneratedQuiz, IQuizQuestion, TDifficulty } from '../quiz-contract';
import {
  MAX_WARD_QUESTIONS, WARD_PASS_SCORE, type IAnswerGrade, type IAttemptView,
  type ISavedAnswer, type IWardMap,
} from '../ward-contract';
import { gradeShortResponse } from './short-response';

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
  completed_at: Date | null;
  score: number | null;
}

export type TAttemptAction =
  | { action: 'answer'; questionId: string; choiceIds: string[]; response: string }
  | { action: 'advance'; questionId: string };

export class WardPlayError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

const attemptFields = 'id,quiz_id,ward_index,question_start,question_count,cursor,timed,'
  + 'answers,started_at,completed_at,score';

function groupWards(questions: IQuizQuestion[]) {
  const wards: { title: string; start: number; count: number }[] = [];
  for (const [index, question] of questions.entries()) {
    const current = wards.at(-1);
    if (current && current.title === question.topic && current.count < MAX_WARD_QUESTIONS) {
      current.count += 1;
    } else {
      wards.push({ title: question.topic, start: index, count: 1 });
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
    ward_index: number; best_score: number | null; active_id: string | null;
  }>(`
    select ward_index, max(score) as best_score,
      max(id::text) filter (where completed_at is null) as active_id
    from public.quiz_attempts where owner_id = $1 and quiz_id = $2 group by ward_index
  `, [owner, quizId]);
  const marks = new Map(rows.map(row => [row.ward_index, row]));
  return {
    title: quiz.title,
    difficulty,
    wards: groupWards(quiz.questions).map((ward, index) => ({
      title: ward.title,
      index,
      questionCount: ward.count,
      isUnlocked: index === 0 || (marks.get(index - 1)?.best_score ?? -1) >= WARD_PASS_SCORE,
      bestScore: marks.get(index)?.best_score ?? null,
      activeAttemptId: marks.get(index)?.active_id ?? null,
    })),
  };
}

export async function startWard(database: TDatabase, owner: string, quizId: string,
  wardIndex: number, timed: boolean, requestId: string = randomUUID()) {
  const { quiz } = await loadQuiz(database, owner, quizId);
  const ward = groupWards(quiz.questions)[wardIndex];
  if (!ward) throw new WardPlayError('Ward not found.', 404);
  if (wardIndex > 0) {
    const prior = await database.query(`
      select 1 from public.quiz_attempts
      where owner_id = $1 and quiz_id = $2 and ward_index = $3 and score >= $4
      limit 1
    `, [owner, quizId, wardIndex - 1, WARD_PASS_SCORE]);
    if (!prior.rows.length) throw new WardPlayError('Clear the previous ward first.', 409);
  }
  const { rows } = await database.query<{ id: string }>(
    'select public.open_quiz_attempt($1, $2, $3, $4, $5, $6, $7) as id',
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

function projectAttempt(attempt: IAttemptRow, quiz: IGeneratedQuiz): IAttemptView {
  const { id, prompt, topic, choices, format, correctChoiceIds, rationale, tip, citations } =
    currentQuestion(attempt, quiz);
  const answer = attempt.answers[attempt.cursor];
  return {
    id: attempt.id,
    quizId: attempt.quiz_id,
    wardIndex: attempt.ward_index,
    title: topic,
    cursor: attempt.cursor,
    questionCount: attempt.question_count,
    timed: attempt.timed,
    startedAt: new Date(attempt.started_at).toISOString(),
    completedAt: attempt.completed_at ? new Date(attempt.completed_at).toISOString() : null,
    score: attempt.score,
    question: { id, prompt, topic, choices, format },
    feedback: answer ? { ...answer, correctChoiceIds, rationale, tip, citations } : null,
  };
}

export async function getAttempt(database: TDatabase, owner: string, id: string) {
  const attempt = await readAttempt(database, owner, id);
  const { quiz } = await loadQuiz(database, owner, attempt.quiz_id);
  return projectAttempt(attempt, quiz);
}

export async function changeAttempt(database: TDatabase, owner: string, id: string,
  input: TAttemptAction,
  grader: (question: IQuizQuestion, response: string) => Promise<IAnswerGrade> = gradeShortResponse,
) {
  const attempt = await readAttempt(database, owner, id);
  const { quiz } = await loadQuiz(database, owner, attempt.quiz_id);
  const question = currentQuestion(attempt, quiz);
  if (attempt.completed_at) return projectAttempt(attempt, quiz);
  if (question.id !== input.questionId) {
    if (input.action === 'advance' && attempt.answers.some(answer =>
      answer.questionId === input.questionId)) return projectAttempt(attempt, quiz);
    throw new WardPlayError('This ward advanced on another device. Reloaded your progress.', 409);
  }
  const previous = attempt.answers[attempt.cursor];

  if (input.action === 'advance') {
    if (!previous) throw new WardPlayError('Submit an answer first.', 409);
    const isLast = attempt.cursor === attempt.question_count - 1;
    const total = attempt.answers.reduce((score, answer) => score + answer.score, 0);
    const score = Math.floor(total / attempt.question_count * 100 + 1e-7) / 100;
    await database.query(`
      update public.quiz_attempts set cursor = case when $4 then cursor else cursor + 1 end,
        score = case when $4 then $5::double precision else null end,
        completed_at = case when $4 then now() else null end
      where owner_id = $1 and id = $2 and cursor = $3 and completed_at is null
        and jsonb_array_length(answers) = cursor + 1
    `, [owner, id, attempt.cursor, isLast, score]);
  } else if (!previous) {
    let grade: IAnswerGrade;
    let gradingToken: string | null = null;
    if (question.format === 'short_response') {
      if (!input.response.trim() || input.choiceIds.length) {
        throw new WardPlayError('Enter a short response.', 400);
      }
      gradingToken = randomUUID();
      const claim = await database.query(`
        update public.quiz_attempts set grading_token = $4,
          grading_expires_at = now() + interval '40 seconds'
        where owner_id = $1 and id = $2 and cursor = $3 and completed_at is null
          and jsonb_array_length(answers) = cursor
          and (grading_expires_at is null or grading_expires_at <= now())
        returning id
      `, [owner, id, attempt.cursor, gradingToken]);
      if (!claim.rows.length) {
        const saved = await readAttempt(database, owner, id);
        if (saved.cursor !== attempt.cursor || saved.answers[saved.cursor]) {
          return projectAttempt(saved, quiz);
        }
        throw new WardPlayError('This response is already being graded. Try again shortly.', 409);
      }
      try {
        grade = await grader(question, input.response);
      } catch {
        await database.query(`
          update public.quiz_attempts set grading_token = null, grading_expires_at = null
          where owner_id = $1 and id = $2 and grading_token = $3
        `, [owner, id, gradingToken]);
        const saved = await readAttempt(database, owner, id);
        if (saved.cursor !== attempt.cursor || saved.answers[saved.cursor]) {
          return projectAttempt(saved, quiz);
        }
        throw new WardPlayError('Short-response grading is unavailable. Try again.', 503);
      }
    } else {
      const choices = new Set(input.choiceIds);
      if (input.response || choices.size === 0 || choices.size !== input.choiceIds.length
        || (question.format === 'multiple_choice' && choices.size !== 1)
        || input.choiceIds.some(choice => !question.choices.some(item => item.id === choice))) {
        throw new WardPlayError('Choose a valid answer.', 400);
      }
      const correct = question.correctChoiceIds.length === choices.size
        && question.correctChoiceIds.every(choice => choices.has(choice));
      grade = { score: correct ? 100 : 0, rubric: [] };
    }
    const answer: ISavedAnswer = {
      questionId: question.id, choiceIds: input.choiceIds, response: input.response, ...grade,
    };
    await database.query(`
      update public.quiz_attempts set answers = answers || $4::jsonb,
        grading_token = null, grading_expires_at = null
      where owner_id = $1 and id = $2 and cursor = $3 and completed_at is null
        and jsonb_array_length(answers) = cursor and grading_token is not distinct from $5::uuid
    `, [owner, id, attempt.cursor, JSON.stringify([answer]), gradingToken]);
  }

  return projectAttempt(await readAttempt(database, owner, id), quiz);
}
