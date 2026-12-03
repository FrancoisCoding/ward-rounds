import { z } from 'zod';
import { scenarioSchema, type TActivityAction } from '../study-activities';
import { gradeWardAnswer } from '../solo-scoring';
import { explainWardAnswer, presentWardQuestion } from '../ward-contract';
import { orderQuizChoices } from './quiz-choice-order';
import { ActivityError, type TStoredActivity } from './activity-store';
import type { IDatabaseTransaction } from './database-query';

const answerSchema = z.object({
  choices: z.array(z.string()),
  accuracyPoints: z.number(),
  speedPoints: z.number(),
  elapsedMs: z.number().nullable(),
});
const attemptSchema = z.object({
  id: z.uuid(),
  snapshot: scenarioSchema,
  answers: z.array(answerSchema),
  timed: z.boolean(),
  question_started_at: z.coerce.date(),
  paused_at: z.coerce.date().nullable(),
  elapsed_ms: z.number(),
  completed_at: z.coerce.date().nullable(),
});
type TScenarioAttempt = z.infer<typeof attemptSchema>;

/** Reveal grades only after all stages, including when an attempt is resumed. */
export function scenarioView(attempt: TScenarioAttempt, now = new Date()) {
  const { snapshot, answers } = attempt;
  const completed = Boolean(attempt.completed_at);
  const cursor = Math.min(answers.length, 2);
  const question = snapshot.questions[cursor];
  const elapsedMs =
    attempt.elapsed_ms +
    (attempt.timed && !completed
      ? Math.max(0, (attempt.paused_at ?? now).getTime() - attempt.question_started_at.getTime())
      : 0);
  return {
    id: attempt.id,
    caseId: snapshot.id,
    title: snapshot.title,
    assessment: snapshot.assessment,
    notes: snapshot.notes,
    diagnosisKind: snapshot.diagnosisKind,
    cursor,
    timed: attempt.timed,
    isPaused: Boolean(attempt.paused_at),
    elapsedMs,
    completed,
    savedChoices: answers.map((answer) => answer.choices),
    updates: snapshot.questions
      .slice(0, cursor + 1)
      .flatMap((item) => (item.caseStudy?.update ? [item.caseStudy.update] : [])),
    question: completed
      ? null
      : presentWardQuestion(question, undefined, (choices) =>
          orderQuizChoices(attempt.id, question, choices),
        ),
    review: completed
      ? snapshot.questions.map((item, index) => ({
          question: item,
          ...answers[index],
          breakdown: explainWardAnswer(
            item,
            { choiceIds: answers[index].choices, score: answers[index].accuracyPoints },
            2,
          ),
          stage: ['Priority action', 'Diagnosis', 'Continued care'][index],
        }))
      : null,
  };
}

/** Save a fixed case timeline and server-timed choices without early outcome disclosure. */
export async function changeScenario(
  connection: IDatabaseTransaction,
  owner: string,
  activity: TStoredActivity,
  action: TActivityAction,
  now = new Date(),
) {
  if (activity.payload?.kind !== 'scenario') throw new ActivityError('Scenario not ready.', 409);
  if (action.action === 'start') {
    const scenario = activity.payload.cases.find((item) => item.id === action.caseId);
    if (!scenario) throw new ActivityError('Case not found.', 404);
    await connection.query(
      `INSERT INTO public.scenario_attempts
      (id,owner_id,activity_id,case_id,snapshot,revision,timed,question_started_at)
      VALUES ($1,$2,$3,$4,$5::jsonb,$6,$7,$8) ON CONFLICT(id) DO NOTHING`,
      [
        action.requestId,
        owner,
        activity.id,
        scenario.id,
        JSON.stringify(scenario),
        activity.revision,
        action.timed,
        now,
      ],
    );
  }
  const id =
    action.action === 'start' ? action.requestId : 'attemptId' in action ? action.attemptId : null;
  const rows = await connection.query<TScenarioAttempt>(
    `SELECT id,snapshot,answers,timed,
    question_started_at,paused_at,elapsed_ms,completed_at FROM public.scenario_attempts
    WHERE id=$1 AND owner_id=$2 AND activity_id=$3 FOR UPDATE`,
    [id, owner, activity.id],
  );
  if (!rows.rows[0]) throw new ActivityError('Attempt not found.', 404);
  const attempt = attemptSchema.parse(rows.rows[0]);
  if (action.action === 'start' && attempt.snapshot.id !== action.caseId) {
    throw new ActivityError('This start request belongs to another case.');
  }
  if (action.action === 'attempt') return scenarioView(attempt, now);
  if (action.action === 'answer') {
    const previous = attempt.answers[action.position];
    if (previous) {
      if (
        JSON.stringify([...previous.choices].sort()) !== JSON.stringify([...action.choices].sort())
      ) {
        throw new ActivityError('This response is already locked.');
      }
      return scenarioView(attempt, now);
    }
    if (action.position !== attempt.answers.length || attempt.completed_at) {
      throw new ActivityError('Complete the current stage first.');
    }
    if (attempt.paused_at) throw new ActivityError('Resume the timer before answering.');
    const elapsedMs = attempt.timed
      ? attempt.elapsed_ms +
        Math.max(0, (attempt.paused_at ?? now).getTime() - attempt.question_started_at.getTime())
      : null;
    const grade = gradeWardAnswer(
      attempt.snapshot.questions[action.position],
      action.choices,
      elapsedMs,
      2,
    );
    if (!grade) throw new ActivityError('Choose the required valid answers.', 400);
    attempt.answers.push({ choices: action.choices, ...grade, elapsedMs });
    attempt.completed_at = attempt.answers.length === 3 ? now : null;
    attempt.question_started_at = now;
    attempt.elapsed_ms = 0;
    attempt.paused_at = null;
  } else if (action.action === 'pause' && !attempt.paused_at && !attempt.completed_at) {
    attempt.paused_at = now;
  } else if (action.action === 'resume' && attempt.paused_at && !attempt.completed_at) {
    attempt.elapsed_ms += Math.max(
      0,
      attempt.paused_at.getTime() - attempt.question_started_at.getTime(),
    );
    attempt.question_started_at = now;
    attempt.paused_at = null;
  }
  await connection.query(
    `UPDATE public.scenario_attempts SET answers=$3::jsonb,
    question_started_at=$4,paused_at=$5,elapsed_ms=$6,completed_at=$7 WHERE id=$1 AND owner_id=$2`,
    [
      attempt.id,
      owner,
      JSON.stringify(attempt.answers),
      attempt.question_started_at,
      attempt.paused_at,
      attempt.elapsed_ms,
      attempt.completed_at,
    ],
  );
  return scenarioView(attempt, now);
}
