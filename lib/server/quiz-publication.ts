import { generatedQuizSchema, type IGeneratedQuiz, type TDifficulty } from '../quiz-contract';
import { publicPlayQuiz } from '../public-play-quiz';
import { createPublicationPreview } from '../quiz-publication-preview';
import type { TQuizPublicationAction, TQuizPublicationStatus } from '../quiz-publication';
import type { ITransactionalDatabase } from './database-query';

export class QuizPublicationError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

interface IPublicationTarget {
  owner: string;
  setId: string;
  quizId: string;
}

/** Publish the reviewed source revision or withdraw it while holding the quiz row lock. */
export async function changeQuizPublication(
  database: ITransactionalDatabase, target: IPublicationTarget, action: TQuizPublicationAction,
): Promise<TQuizPublicationStatus | null> {
  const transaction = await database.connect();
  try {
    await transaction.query('BEGIN');
    const selected = await transaction.query<{
      quiz: IGeneratedQuiz; current_revision: number; difficulty: TDifficulty; moderation_hold: boolean;
    }>(`
      SELECT quiz, current_revision, difficulty, moderation_hold
      FROM public.quiz_generation_jobs
      WHERE id = $1 AND study_set_id = $2 AND owner_id = $3 AND status = 'completed'
      FOR UPDATE
    `, [target.quizId, target.setId, target.owner]);
    const job = selected.rows[0];
    if (!job?.quiz) throw new QuizPublicationError('Quiz not found.', 404);

    if (action.action === 'publish' && job.moderation_hold) {
      throw new QuizPublicationError('This quiz is on moderation hold. Contact a moderator.', 403);
    }
    const active = await transaction.query<{ id: number; ranking_key: string | null; scoring_fingerprint: string | null }>(`
      SELECT id, ranking_key, scoring_fingerprint FROM public.quiz_publications WHERE quiz_id = $1 AND withdrawn_at IS NULL
    `, [target.quizId]);
    if ((active.rows[0]?.id ?? null) !== action.publicationId
      || (action.action === 'publish' && action.revision !== job.current_revision)) {
      throw new QuizPublicationError(
        'This quiz changed. Reload the preview and review it again.', 409,
      );
    }

    if (active.rows[0]) {
      await transaction.query(
        'UPDATE public.quiz_publications SET withdrawn_at = now() WHERE id = $1',
        [active.rows[0].id],
      );
    }

    if (action.action === 'withdraw') {
      await transaction.query(
        'UPDATE public.public_quiz_runs SET revoked_at = now() WHERE quiz_id = $1',
        [target.quizId],
      );
    }
    let publication: TQuizPublicationStatus | null = null;
    if (action.action === 'publish') {
      const quiz = generatedQuizSchema.safeParse(job.quiz);
      if (!quiz.success || !quiz.data.questions.length || !quiz.data.title.trim()) {
        throw new QuizPublicationError(
          'This quiz needs a title and practice questions to publish.', 400,
        );
      }
      const snapshot = createPublicationPreview(quiz.data);
      const inserted = await transaction.query<TQuizPublicationStatus>(`
        INSERT INTO public.quiz_publications
          (quiz_id, private_revision, display_name, difficulty, snapshot, ranking_key, scoring_fingerprint)
        VALUES ($1, $2, $3, $4, $5::jsonb,
          CASE WHEN $7 = public.quiz_ranking_key($6::jsonb) THEN $8 ELSE gen_random_uuid()::text END,
          public.quiz_ranking_key($6::jsonb))
        RETURNING id, private_revision AS "privateRevision", display_name AS "displayName"
      `, [target.quizId, job.current_revision, action.displayName, job.difficulty,
        JSON.stringify(snapshot), JSON.stringify(publicPlayQuiz(quiz.data)),
        active.rows[0]?.scoring_fingerprint ?? null, active.rows[0]?.ranking_key ?? null]);
      publication = inserted.rows[0];
    }
    await transaction.query('COMMIT');
    return publication;
  } catch (error) {
    await transaction.query('ROLLBACK');
    throw error;
  } finally {
    transaction.release();
  }
}
