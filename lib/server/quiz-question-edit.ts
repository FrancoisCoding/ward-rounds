import { generatedQuizSchema, type IGeneratedQuiz } from '../quiz-contract';
import { applyQuestionEdit, type TQuestionEdit } from '../quiz-question-edit';
import type { IDatabaseQuery } from './database-query';

export class QuizQuestionEditError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

interface IQuestionEditTarget {
  owner: string;
  setId: string;
  quizId: string;
  questionId: string;
  revision: number;
}

const changed = 'This quiz changed in another tab. Load the latest revision to compare.';

/** Save one revised question and its history with an owner-scoped revision check. */
export async function saveQuizQuestion(
  database: IDatabaseQuery, target: IQuestionEditTarget, fields: TQuestionEdit,
) {
  const identity = [target.quizId, target.setId, target.owner];
  const selection = await database.query<{ quiz: IGeneratedQuiz; current_revision: number }>(`
    SELECT quiz, current_revision
    FROM public.quiz_generation_jobs
    WHERE id = $1 AND study_set_id = $2 AND owner_id = $3 AND status = 'completed'
  `, identity);
  const row = selection.rows[0];
  if (!row?.quiz) throw new QuizQuestionEditError('Quiz not found.', 404);
  if (row.current_revision !== target.revision) throw new QuizQuestionEditError(changed, 409);
  const quiz = generatedQuizSchema.safeParse(row.quiz);
  if (!quiz.success) throw new QuizQuestionEditError('Could not read the saved quiz.', 409);
  const index = quiz.data.questions.findIndex(question => question.id === target.questionId);
  if (index === -1) throw new QuizQuestionEditError('Question not found.', 404);

  const original = quiz.data.questions[index];
  const question = applyQuestionEdit(original, fields);
  if (!question) {
    throw new QuizQuestionEditError(
      'Check the required number of correct answers in each group.', 400,
    );
  }
  if (JSON.stringify(question) === JSON.stringify(original)) {
    return { revision: target.revision, question };
  }

  const result = await database.query<{ revision: number }>(`
    WITH saved AS (
      UPDATE public.quiz_generation_jobs
      SET quiz = jsonb_set(quiz, ARRAY['questions', $5::text], $6::jsonb),
        current_revision = current_revision + 1, updated_at = now()
      WHERE id = $1 AND study_set_id = $2 AND owner_id = $3 AND status = 'completed'
        AND current_revision = $4
      RETURNING id, current_revision, quiz
    ), snapshots AS (
      INSERT INTO public.quiz_revisions (quiz_id, revision, quiz)
      SELECT id, current_revision - 1, $7::jsonb FROM saved
      UNION ALL
      SELECT id, current_revision, quiz FROM saved
      ON CONFLICT (quiz_id, revision) DO NOTHING
    )
    SELECT current_revision AS revision FROM saved
  `, [...identity, target.revision, index, JSON.stringify(question), JSON.stringify(row.quiz)]);
  if (!result.rows[0]) throw new QuizQuestionEditError(changed, 409);
  return { revision: result.rows[0].revision, question };
}
