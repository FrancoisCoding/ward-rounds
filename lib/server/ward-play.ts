import { randomUUID } from 'node:crypto';
import type { IDatabaseQuery } from './database-query';
import { z } from 'zod';
import { completedAnswerReview } from '../answer-review';
import { generatedQuizSchema, type IGeneratedQuiz, type IQuizQuestion,
  type TDifficulty } from '../quiz-contract';
import {
  MAX_WARD_QUESTIONS, MIN_WARD_QUESTIONS, WARD_PASS_SCORE, presentWardQuestion, explainWardAnswer, partialCreditForWard, savedAnswerSchema, type IAttemptView, type ISavedAnswer,
  type IWardMap, type IWardScoreboard, type TAttemptAction,
} from '../ward-contract';
import { readStudyEvidence } from './study-evidence';
import { orderQuizChoices } from './quiz-choice-order';
import { gradeWardAnswer } from '../solo-scoring';
import { completedCaseReview, disclosedAnswers, disclosedCorrectStreak } from '../quiz-case-feedback';

type TDatabase = IDatabaseQuery;

interface IAttemptRow {
  id: string;
  quiz_id: string;
  quiz_revision: number;
  ward_index: number;
  question_start: number;
  question_count: number;
  cursor: number;
  timed: boolean;
  shuffle_choices: boolean;
  answers: ISavedAnswer[];
  started_at: Date;
  question_started_at: Date | null;
  question_paused_at: Date | null;
  read_at: Date;
  completed_at: Date | null;
  score: number | null;
  scoring_version: number;
  points_total: number | null;
}

export class WardPlayError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

const citationSourceId = z.uuid();

const attemptFields = 'id,quiz_id,quiz_revision,ward_index,question_start,question_count,cursor,timed,shuffle_choices,started_at,'
  + 'answers,question_started_at,question_paused_at,completed_at,score,scoring_version,points_total,'
  + 'clock_timestamp() as read_at';

interface IWardGroup {
  title: string;
  start: number;
  count: number;
  scoredCount: number;
}

function groupWards(questions: IQuizQuestion[]) {
  interface IPlan {
    next?: IWardGroup;
    mixedWards: number;
    wardCount: number;
  }

  const plans: (IPlan | undefined)[] = [];
  plans[questions.length] = { mixedWards: 0, wardCount: 0 };
  for (let start = questions.length - MIN_WARD_QUESTIONS; start >= 0; start -= 1) {
    for (let count = Math.min(MAX_WARD_QUESTIONS, questions.length - start);
      count >= MIN_WARD_QUESTIONS; count -= 1) {
      const remainder = plans[start + count];
      const finalCase = questions[start + count - 1].caseStudy?.id;
      if (!remainder || (finalCase && finalCase === questions[start + count]?.caseStudy?.id)) {
        continue;
      }
      const group = questions.slice(start, start + count);
      const isMixed = group.some(question => question.topic !== group[0].topic);
      const mixedWards = remainder.mixedWards + Number(isMixed);
      const wardCount = remainder.wardCount + 1;
      const previous = plans[start];
      if (!previous || mixedWards < previous.mixedWards
        || (mixedWards === previous.mixedWards && wardCount < previous.wardCount)) {
        plans[start] = {
          next: { title: isMixed ? 'Mixed topics' : group[0].topic, start, count,
            scoredCount: group.filter(question => question.format !== 'short_response').length },
          mixedWards,
          wardCount,
        };
      }
    }
  }
  const wards: IWardGroup[] = [];
  for (let ward = plans[0]?.next; ward; ward = plans[ward.start + ward.count]?.next) {
    wards.push(ward);
  }
  return wards;
}

function rangeKey(start: number, count: number) {
  return `${start}:${count}`;
}

async function loadQuiz(database: TDatabase, owner: string, id: string, revision?: number) {
  const result = await database.query<{
    quiz: IGeneratedQuiz; difficulty: TDifficulty; study_set_id: string;
  }>(`
    SELECT CASE WHEN $3::int IS NULL OR job.current_revision = $3 THEN job.quiz ELSE saved.quiz END
      AS quiz, job.difficulty, job.study_set_id
    FROM public.quiz_generation_jobs AS job
    LEFT JOIN public.quiz_revisions AS saved ON saved.quiz_id = job.id AND saved.revision = $3
    WHERE job.owner_id = $1 AND job.id = $2 AND job.status = 'completed'
  `, [owner, id, revision ?? null]);
  const row = result.rows[0];
  if (!row?.quiz) throw new WardPlayError('Quiz not found.', 404);
  const quiz = generatedQuizSchema.safeParse(row.quiz);
  if (!quiz.success) throw new WardPlayError('This quiz has invalid saved questions.', 409);
  return { ...row, quiz: quiz.data };
}

export async function getWardMap(database: TDatabase, owner: string,
  quizId: string): Promise<IWardMap> {
  const { quiz, difficulty, study_set_id } = await loadQuiz(database, owner, quizId);
  const { rows } = await database.query<{
    question_start: number; question_count: number; id: string; best_score: number | null;
    completed_at: Date | null; has_finished: boolean;
  }>(`
    select distinct on (question_start, question_count) question_start, question_count,
      id, completed_at, max(score) over ward as best_score,
      bool_or(completed_at is not null) over ward as has_finished
    from public.quiz_attempts where owner_id = $1 and quiz_id = $2
    window ward as (partition by question_start, question_count)
    order by question_start, question_count, completed_at desc nulls first, id
  `, [owner, quizId]);
  const marks = new Map(rows.map(row => [rangeKey(row.question_start, row.question_count), row]));
  const wards = groupWards(quiz.questions);
  const groupedRanges = new Set(wards.map(ward => rangeKey(ward.start, ward.count)));
  return {
    title: quiz.title,
    difficulty,
    hasMisses: (await readStudyEvidence(database, owner, study_set_id, quizId))
      .some(item => !item.is_correct),
    wards: wards.map((ward, index) => {
      const mark = marks.get(rangeKey(ward.start, ward.count));
      const priorWard = wards[index - 1];
      const prior = priorWard && marks.get(rangeKey(priorWard.start, priorWard.count));
      return {
        title: ward.title,
        index,
        questionCount: ward.count,
        scoredQuestionCount: ward.scoredCount,
        isUnlocked: !priorWard || (priorWard.scoredCount === 0
          ? prior?.has_finished === true : (prior?.best_score ?? -1) >= WARD_PASS_SCORE),
        hasFinished: mark?.has_finished ?? false,
        bestScore: mark?.best_score ?? null,
        activeAttemptId: mark && !mark.completed_at ? mark.id : null,
      };
    }),
    previousAttempts: rows.filter(row => !groupedRanges.has(
      rangeKey(row.question_start, row.question_count),
    )).map(row => ({
      id: row.id,
      title: quiz.questions[row.question_start]?.topic ?? 'Practice',
      isComplete: Boolean(row.completed_at),
    })),
  };
}

export async function getWardScoreboard(database: TDatabase, owner: string, quizId: string,
  wardIndex: number, page = 0, attemptId?: string): Promise<IWardScoreboard> {
  const { quiz } = await loadQuiz(database, owner, quizId);
  const attempt = attemptId ? (await database.query<{
    question_start: number; question_count: number; quiz_revision: number;
    timed: boolean; scoring_version: number; completed_at: Date | null;
  }>(`
    SELECT question_start, question_count, quiz_revision, timed, scoring_version, completed_at FROM public.quiz_attempts
    WHERE id = $1 AND owner_id = $2 AND quiz_id = $3
  `, [attemptId, owner, quizId])).rows[0] : null;
  const ward = attempt
    ? { start: attempt.question_start, count: attempt.question_count }
    : attemptId ? null : groupWards(quiz.questions)[wardIndex];
  if (!ward) throw new WardPlayError('Ward not found.', 404);
  const { rows } = await database.query<{
    id: string; score: number | null; points_total: number | null; completed_at: Date;
    best_points: number | null;
  }>(`
    select id, score, points_total, completed_at, max(points_total) over() as best_points
    from public.quiz_attempts
    where owner_id = $1 and quiz_id = $2 and question_start = $3 and question_count = $4
      and completed_at is not null
    order by completed_at desc, id
    limit 6 offset $5
  `, [owner, quizId, ward.start, ward.count, page * 5]);
  const comparison = attempt?.completed_at && attemptId ? (await database.query<{
    accuracy: number | null; points: number | null;
  }>(`
    SELECT max(score)::float AS accuracy, max(points_total)::float AS points
    FROM public.quiz_attempts
    WHERE owner_id=$1 AND quiz_id=$2 AND question_start=$3 AND question_count=$4
      AND quiz_revision=$5 AND timed=$6 AND scoring_version=$7
      AND id<>$8 AND completed_at<$9
  `, [owner, quizId, ward.start, ward.count, attempt.quiz_revision, attempt.timed,
    attempt.scoring_version, attemptId, attempt.completed_at])).rows[0] : undefined;
  return {
    comparison,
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
    const previous = wards[wardIndex - 1];
    const prior = await database.query(`
      select 1 from public.quiz_attempts
      where owner_id = $1 and quiz_id = $2 and question_start = $3 and question_count = $4
        and completed_at is not null and (score >= $5 or $6::boolean)
      limit 1
    `, [owner, quizId, previous.start, previous.count, WARD_PASS_SCORE, previous.scoredCount === 0]);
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
  const row = rows[0];
  if (!row) throw new WardPlayError('Saved attempt not found.', 404);
  const answers = z.array(savedAnswerSchema).safeParse(row.answers);
  if (!answers.success) throw new WardPlayError('This attempt has invalid saved answers.', 409);
  return { ...row, answers: answers.data };
}

function currentQuestion(attempt: IAttemptRow, quiz: IGeneratedQuiz) {
  const question = quiz.questions[attempt.question_start + attempt.cursor];
  if (!question) throw new WardPlayError('Question not found for this revision.', 409);
  return question;
}

function wardTotals(attempt: IAttemptRow, quiz: IGeneratedQuiz, onlyDisclosed = false) {
  const totals = { scoredQuestionCount: 0, accuracyPoints: 0, speedPoints: 0 };
  const visible = onlyDisclosed ? disclosedAnswers(quiz.questions, attempt.answers) : attempt.answers;
  for (let index = 0; index < attempt.question_count; index += 1) {
    const question = quiz.questions[attempt.question_start + index];
    const answer = visible.find((item) => item.questionId === question?.id);
    const previouslyGraded = attempt.scoring_version === 0 && answer?.rubric?.length;
    if (!question || (question.format === 'short_response' && !previouslyGraded)) continue;
    totals.scoredQuestionCount += 1;
    totals.accuracyPoints += answer?.score ?? 0;
    totals.speedPoints += answer?.speedPoints ?? 0;
  }
  return totals;
}

function choiceOrder(attempt: IAttemptRow, question: IQuizQuestion,
  choices = question.choices) {
  return attempt.shuffle_choices ? orderQuizChoices(attempt.id, question, choices) : choices;
}

function projectAttempt(attempt: IAttemptRow, quiz: IGeneratedQuiz): IAttemptView {
  const question = currentQuestion(attempt, quiz);
  const { topic, format, correctChoiceIds, rationale, tip, citations, rubric } = question;
  const answer = attempt.answers[attempt.cursor];
  const totals = wardTotals(attempt, quiz, true);
  const isDisclosed = disclosedAnswers(quiz.questions, attempt.answers)
    .some((item) => item.questionId === question.id);
  const wards = groupWards(quiz.questions);
  const wardIndex = wards.findIndex(ward =>
    ward.start === attempt.question_start && ward.count === attempt.question_count,
  );
  const usesSpeedPoints = attempt.scoring_version === 1 && attempt.timed;
  const clockStart = attempt.timed
    ? attempt.question_started_at ?? (usesSpeedPoints ? null : attempt.started_at) : null;
  const previousGrade = !usesSpeedPoints && format === 'short_response' && answer?.rubric?.length
    ? answer.rubric : undefined;
  const caseStudy = question.caseStudy;
  const caseUpdates = caseStudy && quiz.questions
    .slice(0, attempt.question_start + attempt.cursor + 1)
    .flatMap(item => item.caseStudy?.id === caseStudy.id && item.caseStudy.update
      ? [item.caseStudy.update] : []);
  const displayQuestion = presentWardQuestion(question, caseUpdates,
    choices => choiceOrder(attempt, question, choices));
  return {
    id: attempt.id,
    quizId: attempt.quiz_id,
    wardIndex: wardIndex < 0 ? attempt.ward_index : wardIndex,
    isPreviousLayout: wardIndex < 0,
    title: wards[wardIndex]?.title ?? topic,
    cursor: attempt.cursor,
    questionCount: attempt.question_count,
    isPaused: Boolean(attempt.question_paused_at),
    questionStartedAt: clockStart ? new Date(clockStart).toISOString() : null,
    questionElapsedMs: clockStart
      ? Math.max(0, new Date(attempt.question_paused_at ?? attempt.read_at).getTime()
          - new Date(clockStart).getTime()) : null,
    completedAt: attempt.completed_at ? new Date(attempt.completed_at).toISOString() : null,
    score: attempt.score,
    ...totals,
    accuracyPoints: Math.round(totals.accuracyPoints * 100) / 100,
    usesSpeedPoints,
    correctStreak: disclosedCorrectStreak(quiz.questions, attempt.answers),
    totalPoints: usesSpeedPoints && totals.scoredQuestionCount > 0
      ? (attempt.points_total ?? Math.round(totals.accuracyPoints + totals.speedPoints)) : null,
    question: displayQuestion,
    submittedAnswer: answer && !isDisclosed ? {
      choiceIds: answer.choiceIds, response: answer.response, elapsedMs: answer.elapsedMs ?? null,
    } : undefined,
    caseReview: completedCaseReview(quiz.questions, attempt.answers, question, quiz.formatVersion),
    completedReview: attempt.completed_at ? completedAnswerReview(quiz.questions, attempt.answers,
      quiz.formatVersion, { start: attempt.question_start, count: attempt.question_count }) : undefined,
    partialCredit: attempt.completed_at ? partialCreditForWard(
      quiz.questions.slice(attempt.question_start, attempt.question_start + attempt.question_count),
      disclosedAnswers(quiz.questions, attempt.answers), quiz.formatVersion,
    ) : undefined,
    feedback: answer && isDisclosed ? {
      questionId: answer.questionId, choiceIds: answer.choiceIds, response: answer.response,
      score: answer.score,
      speedPoints: answer.speedPoints, elapsedMs: answer.elapsedMs,
      correctChoiceIds, rationale, tip, citations, rubric, previousGrade,
      breakdown: explainWardAnswer(question, answer, quiz.formatVersion),
    } : null,
  };
}

async function presentAttempt(database: TDatabase, owner: string, attempt: IAttemptRow,
  quiz: IGeneratedQuiz) {
  if (attempt.scoring_version === 1 && attempt.timed && !attempt.question_started_at && !attempt.completed_at
    && !attempt.answers[attempt.cursor] && currentQuestion(attempt, quiz).format !== 'short_response') {
    const { rows } = await database.query<IAttemptRow>(`
      update public.quiz_attempts set question_started_at = clock_timestamp()
      where owner_id = $1 and id = $2 and cursor = $3 and completed_at is null
        and question_started_at is null and jsonb_array_length(answers) = cursor
      returning ${attemptFields}
    `, [owner, attempt.id, attempt.cursor]);
    attempt = rows[0] ?? await readAttempt(database, owner, attempt.id);
  }
  const view = projectAttempt(attempt, quiz);
  const references = [...(view.feedback?.citations ?? []),
    ...(view.caseReview?.flatMap((item) => item.feedback.citations) ?? []),
    ...(view.completedReview?.flatMap((item) => item.feedback.citations) ?? [])];
  const sourceIds = [...new Set(references.map(citation => citation.sourceId))]
    .filter(id => citationSourceId.safeParse(id).success);
  if (!sourceIds.length) return view;
  const { rows } = await database.query<{ id: string; title: string }>(
    'SELECT id, title FROM public.study_sources WHERE owner_id = $1 AND id = ANY($2::uuid[])',
    [owner, sourceIds],
  );
  const titles = new Map(rows.map(source => [source.id, source.title]));
  return {
    ...view,
    feedback: view.feedback ? {
      ...view.feedback,
      citations: view.feedback.citations.map(citation => ({
        ...citation,
        sourceTitle: titles.get(citation.sourceId) ?? citation.sourceTitle,
      })),
    } : null,
    completedReview: view.completedReview?.map(item => ({ ...item, feedback: {
      ...item.feedback, citations: item.feedback.citations.map(citation => ({
        ...citation, sourceTitle: titles.get(citation.sourceId) ?? citation.sourceTitle,
      })),
    } })),
    caseReview: view.caseReview?.map((item) => ({ ...item, feedback: {
      ...item.feedback, citations: item.feedback.citations.map((citation) => ({
        ...citation, sourceTitle: titles.get(citation.sourceId) ?? citation.sourceTitle,
      })),
    } })),
  };
}

export async function getAttempt(database: TDatabase, owner: string, id: string,
  expectedQuizId?: string) {
  const attempt = await readAttempt(database, owner, id);
  if (expectedQuizId && attempt.quiz_id !== expectedQuizId) {
    throw new WardPlayError('This attempt belongs to another quiz.', 404);
  }
  const { quiz } = await loadQuiz(database, owner, attempt.quiz_id, attempt.quiz_revision);
  return presentAttempt(database, owner, attempt, quiz);
}

export async function changeAttempt(database: TDatabase, owner: string, id: string,
  input: TAttemptAction,
  submittedAt?: Date,
) {
  const attempt = await readAttempt(database, owner, id);
  const { quiz } = await loadQuiz(database, owner, attempt.quiz_id, attempt.quiz_revision);
  const question = currentQuestion(attempt, quiz);
  if (attempt.completed_at) return presentAttempt(database, owner, attempt, quiz);
  if (question.id !== input.questionId) {
    if (input.action === 'advance' && attempt.answers.some(answer =>
      answer.questionId === input.questionId)) return presentAttempt(database, owner, attempt, quiz);
    throw new WardPlayError('This ward advanced on another device. Reloaded your progress.', 409);
  }
  const previous = attempt.answers[attempt.cursor];
  if (input.action === 'pause' || input.action === 'resume') {
    if (!attempt.timed || !attempt.question_started_at || previous) {
      throw new WardPlayError('This question has no running timer.', 409);
    }
    if (input.action === 'pause') {
      await database.query(`
        UPDATE public.quiz_attempts SET question_paused_at=clock_timestamp()
        WHERE owner_id=$1 AND id=$2 AND cursor=$3 AND completed_at IS NULL
          AND question_paused_at IS NULL AND question_started_at IS NOT NULL
          AND jsonb_array_length(answers)=cursor
      `, [owner, id, attempt.cursor]);
    } else {
      await database.query(`
        UPDATE public.quiz_attempts
        SET question_started_at=question_started_at + (clock_timestamp() - question_paused_at),
          question_paused_at=NULL
        WHERE owner_id=$1 AND id=$2 AND cursor=$3 AND completed_at IS NULL
          AND question_paused_at IS NOT NULL
      `, [owner, id, attempt.cursor]);
    }
    return presentAttempt(database, owner, await readAttempt(database, owner, id), quiz);
  }
  if (attempt.question_paused_at) throw new WardPlayError('Resume the timer first.', 409);

  if (input.action === 'advance') {
    if (!previous) throw new WardPlayError('Submit an answer first.', 409);
    const isLast = attempt.cursor === attempt.question_count - 1;
    const { accuracyPoints, scoredQuestionCount, speedPoints } = wardTotals(attempt, quiz);
    const score = scoredQuestionCount > 0 ? Math.floor(accuracyPoints / scoredQuestionCount * 100
      + 1e-7) / 100 : null;
    const points = attempt.scoring_version === 1 && attempt.timed && score !== null
      ? Math.round(accuracyPoints + speedPoints) : null;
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
      if (input.response) throw new WardPlayError('Choose a valid answer.', 400);
      if (attempt.scoring_version === 1 && attempt.timed) {
        if (!attempt.question_started_at) {
          throw new WardPlayError('Open the question before submitting an answer.', 409);
        }
        elapsedMs = (submittedAt ?? new Date(attempt.read_at)).getTime()
          - new Date(attempt.question_started_at).getTime();
        if (elapsedMs < 0) throw new WardPlayError('Open the question and try again.', 409);
      }
      const points = gradeWardAnswer(question, input.choiceIds, elapsedMs, quiz.formatVersion);
      if (!points) throw new WardPlayError('Choose the required answers for each group.', 400);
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
        and jsonb_array_length(answers) = cursor and question_paused_at is null
    `, [owner, id, attempt.cursor, JSON.stringify([answer])]);
  }

  return presentAttempt(database, owner, await readAttempt(database, owner, id), quiz);
}
