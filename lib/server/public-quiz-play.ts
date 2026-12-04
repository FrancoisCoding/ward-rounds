import { randomUUID } from 'node:crypto';
import { completedAnswerReview } from '../answer-review';
import { z } from 'zod';
import { generatedQuizSchema, type IGeneratedQuiz } from '../quiz-contract';
import { orderQuizChoices } from './quiz-choice-order';
import { publicPlayQuiz } from '../public-play-quiz';
import { gradeWardAnswer } from '../solo-scoring';
import { completedCaseReview, disclosedAnswers, disclosedCorrectStreak } from '../quiz-case-feedback';
import { explainWardAnswer, partialCreditForWard, presentWardQuestion, savedAnswerSchema,
  type IAttemptView, type ISavedAnswer, type TAttemptAction } from '../ward-contract';
import type { ITransactionalDatabase } from './database-query';

export class PublicPlayError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}
interface IRun {
  id: string; quiz: IGeneratedQuiz; quiz_id: string; cursor: number; timed: boolean;
  answers: ISavedAnswer[]; question_started_at: Date; completed_at: Date | null; read_at: Date;
}
const fields = '*, clock_timestamp() AS read_at';

function presentRun(run: IRun): IAttemptView {
  const quiz = generatedQuizSchema.parse(run.quiz);
  const answers = z.array(savedAnswerSchema).parse(run.answers);
  const question = quiz.questions[run.cursor];
  const answer = answers[run.cursor];
  const visible = disclosedAnswers(quiz.questions, answers);
  const accuracyPoints = visible.reduce((total, item) => total + item.score, 0);
  const speedPoints = visible.reduce((total, item) => total + (item.speedPoints ?? 0), 0);
  const isDisclosed = visible.some((item) => item.questionId === question.id);
  const scoredCount = quiz.questions.filter(item => item.format !== 'short_response').length;
  return {
    id: run.id, quizId: run.quiz_id, wardIndex: 0, isPreviousLayout: false, title: quiz.title,
    cursor: run.cursor, questionCount: quiz.questions.length, scoredQuestionCount: scoredCount,
    questionStartedAt: run.timed ? run.question_started_at.toISOString() : null,
    questionElapsedMs: run.timed
      ? Math.max(0, run.read_at.getTime() - run.question_started_at.getTime()) : null,
    completedAt: run.completed_at?.toISOString() ?? null,
    score: run.completed_at && scoredCount ? Math.round(accuracyPoints / scoredCount) : null,
    accuracyPoints, speedPoints, totalPoints: accuracyPoints + speedPoints,
    usesSpeedPoints: run.timed,
    correctStreak: disclosedCorrectStreak(quiz.questions, answers),
    submittedAnswer: answer && !isDisclosed ? {
      choiceIds: answer.choiceIds, response: answer.response, elapsedMs: answer.elapsedMs ?? null,
    } : undefined,
    caseReview: completedCaseReview(quiz.questions, answers, question, quiz.formatVersion),
    question: presentWardQuestion(question, question.caseStudy ? quiz.questions
      .slice(0, run.cursor + 1).flatMap(item =>
        item.caseStudy?.id === question.caseStudy?.id && item.caseStudy?.update
          ? [item.caseStudy?.update] : []) : undefined, choices =>
        orderQuizChoices(run.id, question, choices)),
    completedReview: run.completed_at ? completedAnswerReview(quiz.questions, answers, quiz.formatVersion)
      .map(item => ({ ...item, feedback: { ...item.feedback, citations: [] } })) : undefined,
    partialCredit: run.completed_at ? partialCreditForWard(quiz.questions, answers, quiz.formatVersion)
      : undefined,
    feedback: answer && isDisclosed ? {
      ...answer, correctChoiceIds: question.correctChoiceIds, rationale: question.rationale,
      tip: question.tip, citations: [], rubric: question.rubric,
      breakdown: explainWardAnswer(question, answer, quiz.formatVersion),
    } : null,
  };
}

/** Authorize each public operation against current visibility and the player's saved identity. */
export async function publicQuizPlay(database: ITransactionalDatabase, identity: {
  quizId: string; actorHash: string; owner: string | null;
}, action: { type: 'start'; timed: boolean } | { type: 'read' }
  | { type: 'change'; input: TAttemptAction }): Promise<IAttemptView | null> {
  const transaction = await database.connect();
  try {
    await transaction.query('BEGIN');
    await transaction.query('SELECT pg_advisory_xact_lock(hashtext($1))', [identity.actorHash]);
    if (action.type === 'start') {
      await transaction.query(
        'SELECT id FROM public.quiz_generation_jobs WHERE id = $1 FOR KEY SHARE',
        [identity.quizId],
      );
    }
    const publication = (await transaction.query<{
      id: number; quiz: IGeneratedQuiz;
    }>(`
      SELECT publication.id,
        CASE WHEN job.current_revision = publication.private_revision
          THEN job.quiz ELSE revision.quiz END AS quiz
      FROM public.quiz_publications AS publication
      JOIN public.quiz_generation_jobs AS job ON job.id = publication.quiz_id
      LEFT JOIN public.quiz_revisions AS revision
        ON revision.quiz_id = job.id AND revision.revision = publication.private_revision
      WHERE publication.quiz_id = $1 AND publication.withdrawn_at IS NULL
      FOR ${action.type === 'start' ? 'UPDATE' : 'SHARE'} OF publication
    `, [identity.quizId])).rows[0];
    if (!publication) throw new PublicPlayError('This quiz is no longer public.', 404);

    let run: IRun | undefined;
    if (action.type === 'start') {
      const recent = (await transaction.query<{ count: number }>(`
        SELECT count(*)::int AS count FROM public.public_quiz_runs
        WHERE actor_hash = $1 AND started_at > now() - interval '1 hour'
      `, [identity.actorHash])).rows[0].count;
      if (recent >= 20) throw new PublicPlayError('Try again after a short break.', 429);
      const quiz = publicPlayQuiz(generatedQuizSchema.parse(publication.quiz));
      await transaction.query(
        'UPDATE public.quiz_publications SET ranking_key = coalesce(ranking_key, id::text), '
          + 'scoring_fingerprint = coalesce(scoring_fingerprint, public.quiz_ranking_key($2::jsonb)) '
          + 'WHERE id = $1',
        [publication.id, JSON.stringify(quiz)],
      );
      run = (await transaction.query<IRun>(`
        INSERT INTO public.public_quiz_runs
          (id, quiz_id, publication_id, owner_id, actor_hash, quiz, timed, expires_at)
        VALUES ($1,$2,$3,$4,$5,$6::jsonb,$7,
          CASE WHEN $4::uuid IS NULL THEN now() + interval '1 day' ELSE 'infinity' END)
        RETURNING ${fields}
      `, [randomUUID(), identity.quizId, publication.id, identity.owner, identity.actorHash,
        JSON.stringify(quiz), action.timed])).rows[0];
    } else {
      run = (await transaction.query<IRun>(`
        SELECT ${fields} FROM public.public_quiz_runs
        WHERE quiz_id = $1 AND actor_hash = $2 AND expires_at > now() AND revoked_at IS NULL
        ORDER BY started_at DESC, id LIMIT 1 FOR UPDATE
      `, [identity.quizId, identity.actorHash])).rows[0];
    }
    if (run && action.type === 'change' && !run.completed_at) {
      const input = action.input;
      const quiz = generatedQuizSchema.parse(run.quiz);
      const answers = z.array(savedAnswerSchema).parse(run.answers);
      const question = quiz.questions[run.cursor];
      if (input.questionId !== question.id) throw new PublicPlayError('Reload this question.', 409);
      if (input.action === 'pause' || input.action === 'resume') {
        throw new PublicPlayError('Choose untimed play to practice without a clock.', 400);
      }
      if (input.action === 'answer' && !answers[run.cursor]) {
        const elapsedMs = Math.max(0, run.read_at.getTime() - run.question_started_at.getTime());
        const grade = gradeWardAnswer(question, input.choiceIds,
          run.timed ? elapsedMs : null, quiz.formatVersion);
        if (question.format === 'short_response'
          ? !input.response.trim() || input.choiceIds.length > 0 : !grade || Boolean(input.response)) {
          throw new PublicPlayError('Complete the required answers.', 400);
        }
        answers.push({
          questionId: question.id, choiceIds: input.choiceIds, response: input.response,
          score: grade?.accuracyPoints ?? 0, speedPoints: grade?.speedPoints ?? 0,
          elapsedMs: run.timed ? elapsedMs : null, isReview: question.format === 'short_response',
        });
        run = (await transaction.query<IRun>(`
          UPDATE public.public_quiz_runs SET answers = $2::jsonb WHERE id = $1 RETURNING ${fields}
        `, [run.id, JSON.stringify(answers)])).rows[0];
      } else if (input.action === 'advance' && answers[run.cursor]) {
        const isLast = run.cursor === quiz.questions.length - 1;
        run = (await transaction.query<IRun>(`
          UPDATE public.public_quiz_runs SET cursor = cursor + $2,
            completed_at = CASE WHEN $3 THEN clock_timestamp() ELSE NULL END,
            question_started_at = clock_timestamp()
          WHERE id = $1 RETURNING ${fields}
        `, [run.id, isLast ? 0 : 1, isLast])).rows[0];
      }
    }
    const result = run ? presentRun(run) : null;
    if (run?.completed_at && result) {
      result.comparison = (await transaction.query<{
        accuracy: number | null; points: number | null;
      }>(`
        SELECT max(marks.accuracy)::float AS accuracy, max(marks.points)::float AS points
        FROM public.public_quiz_runs AS prior
        CROSS JOIN LATERAL (
          SELECT avg((answer->>'score')::numeric)
              FILTER (WHERE NOT coalesce((answer->>'isReview')::boolean,false)) AS accuracy,
            sum((answer->>'score')::numeric + coalesce((answer->>'speedPoints')::numeric,0)) AS points
          FROM jsonb_array_elements(prior.answers) AS answer
        ) AS marks
        WHERE prior.quiz_id=$1 AND prior.actor_hash=$2 AND prior.timed=$3
          AND prior.completed_at<$4 AND prior.id<>$5 AND prior.revoked_at IS NULL
          AND prior.expires_at>now()
          AND public.quiz_ranking_key(prior.quiz)=public.quiz_ranking_key($6::jsonb)
      `, [identity.quizId, identity.actorHash, run.timed, run.completed_at, run.id,
        JSON.stringify(run.quiz)])).rows[0];
    }
    await transaction.query('COMMIT');
    return result;
  } catch (error) {
    await transaction.query('ROLLBACK');
    throw error;
  } finally {
    transaction.release();
  }
}
