import { randomUUID } from 'node:crypto';
import { DefaultScheduler, Rating } from 'ts-fsrs';
import { z } from 'zod';
import { ActivityError, type TStoredActivity } from './activity-store';
import type { IDatabaseTransaction } from './database-query';
import { preferencesSchema, type TActivityAction } from '../study-activities';

export const SCHEDULER_VERSION = 'ts-fsrs@6.0.1/FSRS-7/0.9/v1';
const scheduler = DefaultScheduler({ version: 'FSRS-7', desiredRetention: 0.9, enableFuzz: false });
const scheduleSchema = z.object({
  cardId: z.string(),
  stability: z.number(),
  stabilityFast: z.number(),
  difficulty: z.number(),
  dueAt: z.coerce.date(),
  lastReviewAt: z.coerce.date().nullable(),
  state: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]),
  scheduleStatus: z.enum(['new', 'learning', 'review']),
  reps: z.number(),
  lapses: z.number(),
  scheduledDays: z.number(),
  learningStep: z.number(),
});
const cardSchema = z.object({
  id: z.uuid(),
  note_id: z.uuid(),
  kind: z.enum(['basic', 'reverse', 'cloze']),
  front: z.string(),
  back: z.string(),
  revision: z.number(),
  state_version: z.number(),
  schedule: scheduleSchema.nullable(),
  due_at: z.coerce.date(),
  is_suspended: z.boolean(),
  buried_day: z.string().nullable(),
  reveal_token: z.uuid().nullable(),
  revealed_version: z.number().nullable(),
  scheduler_version: z.string(),
});
export const cardFields =
  'id,note_id,kind,front,back,revision,state_version,schedule,due_at,' +
  'is_suspended,buried_day,reveal_token,revealed_version,scheduler_version';

/** Calculate study-day boundaries with the saved timezone rather than the device clock. */
export function studyDay(now: Date, timezone: string) {
  const parts = new Intl.DateTimeFormat('en', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  return ['year', 'month', 'day']
    .map((type) => parts.find((part) => part.type === type)?.value)
    .join('-');
}

/** Read private scheduling preferences without inventing a saved timezone. */
export async function vocabularyPreferences(connection: IDatabaseTransaction, owner: string) {
  const result = await connection.query<{ timezone: string; newLimit: number }>(
    'SELECT timezone,new_limit AS "newLimit" FROM vocabulary_preferences WHERE owner_id=$1',
    [owner],
  );
  return {
    ...(result.rows[0] ?? { timezone: 'UTC', newLimit: 20 }),
    isConfigured: Boolean(result.rows.length),
  };
}

async function introductions(connection: IDatabaseTransaction, owner: string, day: string) {
  const result = await connection.query<{ count: number }>(
    `SELECT count(*)::int AS count
    FROM vocabulary_reviews WHERE owner_id=$1 AND local_day=$2 AND was_new`,
    [owner, day],
  );
  return result.rows[0].count;
}

/** Return a single prompt, due counts, and study-day progress without bulk-loading answers. */
export async function vocabularyQueue(
  connection: IDatabaseTransaction,
  owner: string,
  activity: TStoredActivity,
  now = new Date(),
) {
  const preferences = await vocabularyPreferences(connection, owner);
  const day = studyDay(now, preferences.timezone);
  const remaining = Math.max(
    0,
    preferences.newLimit - (await introductions(connection, owner, day)),
  );
  const counts = await connection.query<{
    due: number;
    new: number;
    upcoming: number;
    nextDue: Date | null;
  }>(
    `
    SELECT count(*) FILTER (WHERE schedule IS NOT NULL AND due_at <= $3
      AND buried_day IS DISTINCT FROM $4)::int AS due,
      count(*) FILTER (WHERE schedule IS NULL AND buried_day IS DISTINCT FROM $4)::int AS new,
      count(*) FILTER (WHERE schedule IS NOT NULL AND due_at > $3)::int AS upcoming,
      min(due_at) FILTER (WHERE due_at > $3) AS "nextDue"
    FROM vocabulary_cards WHERE owner_id=$1 AND activity_id=$2 AND NOT is_suspended`,
    [owner, activity.id, now, day],
  );
  const rows = await connection.query<{
    id: string;
    noteId: string;
    front: string;
    kind: string;
    revision: number;
  }>(
    `SELECT id,note_id AS "noteId",front,kind,
    state_version AS revision FROM vocabulary_cards WHERE owner_id=$1 AND activity_id=$2
    AND NOT is_suspended AND buried_day IS DISTINCT FROM $3 AND due_at <= $4
    AND (schedule IS NOT NULL OR $5::integer > 0)
    ORDER BY (schedule IS NULL),due_at,id LIMIT 1`,
    [owner, activity.id, day, now, remaining],
  );
  const reviews = await connection.query<{ events: number; cards: number }>(
    `SELECT
    count(*)::int AS events,count(DISTINCT card_id)::int AS cards FROM vocabulary_reviews
    WHERE owner_id=$1 AND activity_id=$2 AND local_day=$3`,
    [owner, activity.id, day],
  );
  return {
    ...counts.rows[0],
    ...reviews.rows[0],
    remaining,
    preferences,
    card: rows.rows[0] ?? null,
    day,
  };
}

/** Persist one rating and schedule transition, rejecting stale or unrevealed reviews. */
export async function changeVocabularyReview(
  connection: IDatabaseTransaction,
  owner: string,
  activity: TStoredActivity,
  action: TActivityAction,
  now = new Date(),
) {
  if (activity.payload?.kind !== 'vocabulary') throw new ActivityError('Deck not ready.');
  if (action.action === 'preferences') {
    const preferences = preferencesSchema.parse(action);
    await connection.query(
      `INSERT INTO vocabulary_preferences(owner_id,timezone,new_limit)
      VALUES($1,$2,$3) ON CONFLICT(owner_id) DO UPDATE SET timezone=$2,new_limit=$3`,
      [owner, preferences.timezone, preferences.newLimit],
    );
    return { saved: true };
  }
  if (action.action !== 'reveal' && action.action !== 'rate' && action.action !== 'suspend') {
    throw new ActivityError('Choose a valid vocabulary action.', 400);
  }
  if (action.action === 'rate') {
    const previous = await connection.query<{
      card_id: string;
      token: string;
      rating: string;
      result: { dueAt: string };
    }>(
      `SELECT card_id,token,rating,result
      FROM vocabulary_reviews WHERE id=$1 AND owner_id=$2`,
      [action.requestId, owner],
    );
    const event = previous.rows[0];
    if (event) {
      if (
        event.card_id !== action.cardId ||
        event.token !== action.token ||
        event.rating !== action.rating
      )
        throw new ActivityError('This review was already saved.');
      return { saved: true, dueAt: event.result.dueAt };
    }
  }
  const result = await connection.query<z.infer<typeof cardSchema>>(
    `SELECT ${cardFields}
    FROM vocabulary_cards WHERE id=$1 AND owner_id=$2 AND activity_id=$3 FOR UPDATE`,
    [action.cardId, owner, activity.id],
  );
  if (!result.rows[0]) throw new ActivityError('Card not found.', 404);
  const card = cardSchema.parse(result.rows[0]);
  if (action.action === 'suspend') {
    await connection.query(
      `UPDATE vocabulary_cards SET is_suspended=$3,reveal_token=NULL
      WHERE id=$1 AND owner_id=$2`,
      [card.id, owner, action.isSuspended],
    );
    return { saved: true };
  }
  const preferences = await vocabularyPreferences(connection, owner);
  const day = studyDay(now, preferences.timezone);
  if (card.is_suspended || card.buried_day === day || card.due_at > now) {
    throw new ActivityError('This card is not due. Reload your reviews.');
  }
  if (!card.schedule && (await introductions(connection, owner, day)) >= preferences.newLimit) {
    throw new ActivityError('Your daily new-card limit is reached. Due reviews remain available.');
  }
  if (action.action === 'reveal') {
    if (card.state_version !== action.revision)
      throw new ActivityError('This card changed. Reload it.');
    const token = card.reveal_token ?? randomUUID();
    await connection.query(
      `UPDATE vocabulary_cards SET reveal_token=$3,revealed_version=$4
      WHERE id=$1 AND owner_id=$2`,
      [card.id, owner, token, card.state_version],
    );
    const note = activity.payload.notes.find((note) => note.id === card.note_id);
    if (!note) throw new ActivityError('Note not found.', 404);
    return { token, back: card.back, context: note.context, references: note.references };
  }
  if (card.reveal_token !== action.token || card.revealed_version !== card.state_version) {
    throw new ActivityError('This review changed. Reveal the current card again.');
  }
  if (card.scheduler_version !== SCHEDULER_VERSION) {
    throw new ActivityError('This card needs a scheduler migration before review.', 503);
  }
  const engine = await scheduler;
  const prior = card.schedule ?? engine.newCard({ cardId: card.id, now });
  const grades = { again: Rating.Again, hard: Rating.Hard, good: Rating.Good, easy: Rating.Easy };
  const next = engine.review({ card: prior, grade: grades[action.rating], now });
  await connection.query(
    `INSERT INTO vocabulary_reviews(id,owner_id,activity_id,card_id,
    content_revision,token,rating,was_new,local_day,scheduler_version,prior_state,result,created_at)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::jsonb,$12::jsonb,$13)`,
    [
      action.requestId,
      owner,
      activity.id,
      card.id,
      card.revision,
      action.token,
      action.rating,
      !card.schedule,
      day,
      SCHEDULER_VERSION,
      JSON.stringify(prior),
      JSON.stringify(next.card),
      now,
    ],
  );
  await connection.query(
    `UPDATE vocabulary_cards SET schedule=$3::jsonb,due_at=$4,
    state_version=state_version+1,reveal_token=NULL,revealed_version=NULL WHERE id=$1 AND owner_id=$2`,
    [card.id, owner, JSON.stringify(next.card), next.card.dueAt],
  );
  await connection.query(
    `UPDATE vocabulary_cards SET buried_day=$4,reveal_token=NULL
    WHERE owner_id=$1 AND activity_id=$2 AND note_id=$3 AND id<>$5`,
    [owner, activity.id, card.note_id, day, card.id],
  );
  return { saved: true, dueAt: next.card.dueAt.toISOString() };
}
