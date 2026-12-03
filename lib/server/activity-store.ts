import { z } from 'zod';
import {
  activityInputSchema,
  activityPayloadSchema,
  activityRowSchema,
  cardKinds,
  vocabularyConceptKey,
} from '../study-activities';
import type { IDatabaseTransaction, ITransactionalDatabase } from './database-query';

export class ActivityError extends Error {
  constructor(
    message: string,
    readonly status = 409,
  ) {
    super(message);
  }
}
const storedSchema = activityRowSchema.extend({
  source_ids: z.array(z.uuid()),
  variants: z.array(z.enum(cardKinds)),
  difficulty: z.enum(['easy', 'medium', 'hard']),
  exclude_terms: z.array(z.string()),
  payload: activityPayloadSchema.nullable(),
});
export type TStoredActivity = z.infer<typeof storedSchema>;
export const activityFields =
  'id,study_set_id,kind,title,description,status,error_message,' + 'created_at::text,revision';

/** Serialize private study mutations for one learner and roll failures back. */
export async function activityTransaction<T>(
  database: ITransactionalDatabase,
  owner: string,
  handle: (connection: IDatabaseTransaction) => Promise<T>,
) {
  const connection = await database.connect();
  try {
    await connection.query('BEGIN');
    await connection.query('SELECT pg_advisory_xact_lock(hashtext($1))', [owner]);
    const result = await handle(connection);
    await connection.query('COMMIT');
    return result;
  } catch (error) {
    await connection.query('ROLLBACK');
    throw error;
  } finally {
    connection.release();
  }
}

/** Read a private activity under its owner's row lock. */
export async function readActivity(connection: IDatabaseTransaction, owner: string, id: string) {
  const result = await connection.query<TStoredActivity>(
    `SELECT ${activityFields},
    source_ids,variants,difficulty,exclude_terms,payload FROM public.study_activities
    WHERE id=$1 AND owner_id=$2 FOR UPDATE`,
    [id, owner],
  );
  if (!result.rows[0]) throw new ActivityError('Study activity not found.', 404);
  return storedSchema.parse(result.rows[0]);
}

/** Queue an idempotent job using only selected readable materials owned by this learner. */
export async function queueActivity(
  database: ITransactionalDatabase,
  owner: string,
  setId: string,
  input: z.infer<typeof activityInputSchema>,
) {
  return activityTransaction(database, owner, async (connection) => {
    const owned = await connection.query<{ id: string }>(
      'SELECT id FROM public.study_sets WHERE id=$1 AND owner_id=$2',
      [setId, owner],
    );
    if (!owned.rows.length) throw new ActivityError('Study set not found.', 404);
    const previous = await connection.query<{
      id: string;
      kind: string;
      difficulty: string;
      study_set_id: string;
      variants: string[];
    }>(
      'SELECT id,kind,difficulty,study_set_id,variants FROM public.study_activities WHERE id=$1 AND owner_id=$2',
      [input.requestId, owner],
    );
    if (previous.rows.length) {
      const saved = previous.rows[0];
      if (
        saved.kind !== input.kind ||
        saved.difficulty !== input.difficulty ||
        saved.study_set_id !== setId ||
        JSON.stringify([...saved.variants].sort()) !== JSON.stringify([...input.variants].sort())
      ) {
        throw new ActivityError('This generation request was already used with different options.');
      }
      return { id: saved.id };
    }
    if (input.kind === 'scenario') {
      throw new ActivityError('Patient cases are included in medium and hard quizzes. Generate a quiz instead.', 400);
    }
    const recent = await connection.query<{ count: number }>(
      `SELECT count(*)::int AS count
      FROM public.study_activities WHERE owner_id=$1
      AND (status IN ('queued','processing') OR created_at > now()-interval '1 hour')`,
      [owner],
    );
    if (recent.rows[0].count >= 10)
      throw new ActivityError('Wait before generating more activities.', 429);
    const original = input.fromActivityId
      ? await readActivity(connection, owner, input.fromActivityId)
      : null;
    if (
      original &&
      (original.kind !== 'vocabulary' ||
        original.study_set_id !== setId ||
        input.kind !== 'vocabulary' ||
        original.status !== 'completed')
    ) {
      throw new ActivityError('Choose a completed vocabulary deck from this study set.', 400);
    }
    const excluded = [
      ...new Set([
        ...input.excludeTerms,
        ...(original?.exclude_terms ?? []),
        ...(original?.payload?.kind === 'vocabulary'
          ? original.payload.notes.map(vocabularyConceptKey)
          : []),
      ]),
    ];
    const sources = await connection.query<{ id: string }>(
      `SELECT source.id
      FROM public.study_sources source WHERE study_set_id=$1 AND owner_id=$2
      AND (CASE WHEN $3::uuid[] IS NULL THEN is_selected ELSE source.id=ANY($3::uuid[]) END)
      AND EXISTS (SELECT 1 FROM public.study_source_sections section
        WHERE section.source_id=source.id AND length(trim(section.body)) > 0)
      ORDER BY source.created_at,source.id LIMIT 25`,
      [setId, owner, original?.source_ids ?? null],
    );
    if (!sources.rows.length || sources.rows.length > 24) {
      throw new ActivityError('Select 1 to 24 materials with extracted text.', 422);
    }
    if (original && sources.rows.length !== original.source_ids.length) {
      throw new ActivityError(
        'An original material is unavailable. Generate from your current selection instead.',
        422,
      );
    }
    if (input.kind === 'vocabulary') {
      const existing = await connection.query<{ term: string; context: string }>(
        `
        SELECT note->>'term' AS term,coalesce(note->>'context','') AS context
        FROM study_activities activity CROSS JOIN LATERAL jsonb_array_elements(payload->'notes') note
        WHERE owner_id=$1 AND study_set_id=$2 AND kind='vocabulary' AND status='completed'
          AND source_ids && $3::uuid[] AND NOT EXISTS (
            SELECT 1 FROM unnest($4::text[]) requested(kind) WHERE NOT EXISTS (
              SELECT 1 FROM vocabulary_cards card WHERE card.activity_id=activity.id
                AND card.note_id=(note->>'id')::uuid AND card.kind=requested.kind))
          ORDER BY created_at DESC LIMIT 2000`,
        [owner, setId, sources.rows.map((row) => row.id), input.variants],
      );
      excluded.push(...existing.rows.map(vocabularyConceptKey));
    }
    await connection.query(
      `INSERT INTO public.study_activities
      (id,owner_id,study_set_id,kind,source_ids,difficulty,variants,exclude_terms)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [
        input.requestId,
        owner,
        setId,
        input.kind,
        sources.rows.map((row) => row.id),
        input.difficulty,
        input.variants,
        [...new Set(excluded)],
      ],
    );
    return { id: input.requestId };
  });
}
