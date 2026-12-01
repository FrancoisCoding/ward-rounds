import type { ITransactionalDatabase } from './database-query';
import { generatedQuizSchema, type IAdaptiveQuizContext, type IGeneratedQuiz, type TDifficulty } from '../quiz-contract';
import { readStudyEvidence } from './study-evidence';
import { WardPlayError } from './ward-play';

interface IOriginalQuiz {
  study_set_id: string;
  difficulty: TDifficulty;
  source_ids: string[];
  quiz: IGeneratedQuiz;
}

export async function createPracticeQuiz(database: ITransactionalDatabase, owner: string, quizId: string,
  requestId: string, mode: 'missed' | 'rematch') {
  const client = await database.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1::text, 0))', [owner]);
    const { rows: [original] } = await client.query<IOriginalQuiz>(`
      SELECT study_set_id, difficulty, source_ids, quiz FROM public.quiz_generation_jobs
      WHERE id=$1 AND owner_id=$2 AND status='completed'
    `, [quizId, owner]);
    if (!original) throw new WardPlayError('Quiz not found.', 404);
    const savedQuiz = generatedQuizSchema.safeParse(original.quiz);
    if (!savedQuiz.success) throw new WardPlayError('This quiz has invalid saved questions.', 409);
    const sourceQuiz = savedQuiz.data;

    const { rows: [previous] } = await client.query<{ status: string }>(`
      SELECT status FROM public.quiz_generation_jobs
      WHERE id=$1 AND owner_id=$2 AND practice_of=$3 AND (adaptive_context IS NOT NULL)=$4
    `, [requestId, owner, quizId, mode === 'rematch']);

    if (previous && !['completed', 'queued', 'processing'].includes(previous.status)) {
      throw new WardPlayError('Open quiz history to retry this rematch.', 409);
    }
    if (!previous) {
      const evidence = await readStudyEvidence(client, owner, original.study_set_id, quizId);
      const missed = evidence.filter(item => !item.is_correct)
        .sort((a, b) => a.accuracy - b.accuracy).slice(0, 10);
      if (!missed.length) throw new WardPlayError('Complete a ward with a missed question first.', 422);
      const ids = new Set(missed.map(item => item.question_id));
      const missedQuestions = sourceQuiz.questions.filter(question => ids.has(question.id));
      const practiced = new Set(evidence.map(item => item.question_id));
      const related = sourceQuiz.questions.find(question => !practiced.has(question.id)
        && missed.some(item => item.topic === question.topic || item.skill === question.skill));
      const correct = sourceQuiz.questions.filter(question =>
        evidence.some(item => item.is_correct && item.question_id === question.id)).slice(0, 2);

      let quiz: IGeneratedQuiz | null = null;
      let context: IAdaptiveQuizContext | null = null;
      if (mode === 'missed') {
        const questions = [...missedQuestions];
        const reinforcement = questions.length === 1 ? correct[0] ?? related : related;
        if (reinforcement) questions.push(reinforcement);
        if (questions.length < 2 && sourceQuiz.questions.length > 1) {
          const additional = sourceQuiz.questions.find(question => !ids.has(question.id));
          if (additional) questions.push(additional);
        }
        const included = new Set(questions.map(question => question.id));
        const cases = new Set(questions.flatMap(item => item.caseStudy ? [item.caseStudy.id] : []));
        quiz = {
          ...sourceQuiz, title: ('Missed concepts · ' + sourceQuiz.title).slice(0, 180),
          questions: sourceQuiz.questions.filter(item =>
            included.has(item.id) || (item.caseStudy && cases.has(item.caseStudy.id))),
          objectives: [], sourceIssues: [], supplemental: [], coverageNotes: undefined,
          progressOriginQuizId: sourceQuiz.progressOriginQuizId ?? quizId,
        };
      } else {
        const { rows: [queue] } = await client.query<{ active: boolean; count: number }>(`
          SELECT EXISTS (
            SELECT 1 FROM public.quiz_generation_jobs
            WHERE owner_id=$1 AND study_set_id=$2 AND status IN ('queued','processing')
          ) AS active, count(*)::int AS count FROM public.quiz_generation_jobs
          WHERE owner_id=$1 AND status IN ('queued','processing')
        `, [owner, original.study_set_id]);
        if (queue.active || queue.count >= 3) {
          throw new WardPlayError('Wait for the active quiz generation to finish.', 409);
        }
        context = {
          focus: [...new Set(missed.map(item => item.topic + ' / ' + item.skill))],
          previousPrompts: sourceQuiz.questions.slice(0, 80).map(item => item.prompt),
          sourceSections: [...missedQuestions, ...correct].flatMap(item => item.citations
            .map(citation => ({ sourceId: citation.sourceId, position: citation.position }))),
        };
      }
      await client.query(`
        INSERT INTO public.quiz_generation_jobs(id,owner_id,study_set_id,difficulty,source_ids,
          storage_tokens,status,quiz,practice_of,adaptive_context)
        VALUES($1,$2,$3,$4,$5,'{}',$6,$7,$8,$9)
      `, [requestId, owner, original.study_set_id, original.difficulty, original.source_ids,
        quiz ? 'completed' : 'queued', quiz ? JSON.stringify(quiz) : null, quizId,
        context ? JSON.stringify(context) : null]);
    }
    await client.query('COMMIT');
    return { id: requestId, setId: original.study_set_id,
      queued: mode === 'rematch' && previous?.status !== 'completed' };
  } catch (error) {
    await client.query('ROLLBACK');
    if (error instanceof Error && 'code' in error && error.code === '23505') {
      throw new WardPlayError('A practice request is already queued. Check quiz history.', 409);
    }
    throw error;
  } finally {
    client.release();
  }
}
