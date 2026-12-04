import { activityRowSchema } from '../study-activities';
import { readActivity } from './activity-store';
import { vocabularyQueue } from './vocabulary-review';
import type { IDatabaseTransaction } from './database-query';

/** Return owner-scoped summaries, paged notes, and review prompts with no scenario keys. */
export async function activityDetail(
  connection: IDatabaseTransaction,
  owner: string,
  id: string,
  page: number,
  search: string,
  includeNotes = false,
) {
  const activity = await readActivity(connection, owner, id);
  const payload = activity.payload;
  const notes =
    payload?.kind === 'vocabulary'
      ? payload.notes.filter((note) =>
          [note.term, note.definition, ...note.tags]
            .join(' ')
            .toLowerCase()
            .includes(search.toLowerCase()),
        )
      : [];
  const items = includeNotes ? notes.slice((page - 1) * 20, page * 20) : [];
  const cards = await connection.query<{
    id: string;
    note_id: string;
    kind: string;
    front: string;
    is_suspended: boolean;
  }>(
    `SELECT id,note_id,kind,front,is_suspended
    FROM vocabulary_cards WHERE owner_id=$1 AND activity_id=$2 AND note_id=ANY($3::uuid[])
    ORDER BY array_position($3::uuid[],note_id),kind`,
    [owner, id, payload?.kind === 'vocabulary' ? payload.notes.map((note) => note.id) : []],
  );
  const attempts = await connection.query<{
    id: string;
    case_id: string;
    completed: boolean;
    accuracy: number | null;
    started_at: string;
  }>(
    `SELECT id,case_id,completed_at IS NOT NULL AS completed,
    CASE WHEN completed_at IS NOT NULL THEN (SELECT avg((answer->>'accuracyPoints')::numeric)::float
      FROM jsonb_array_elements(answers) answer) ELSE NULL END AS accuracy,
    started_at::text FROM scenario_attempts WHERE owner_id=$1 AND activity_id=$2
    ORDER BY started_at DESC,id DESC LIMIT 30`,
    [owner, id],
  );
  return {
    ...activityRowSchema.parse(activity),
    variants: activity.variants,
    coverage: payload?.coverage ?? [],
    notes: { items, total: notes.length, page },
    cases:
      payload?.kind === 'scenario'
        ? payload.cases.map(({ id, title, diagnosisKind }) => ({ id, title, diagnosisKind }))
        : [],
    cards: cards.rows,
    attempts: attempts.rows,
    queue:
      payload?.kind === 'vocabulary' ? await vocabularyQueue(connection, owner, activity) : null,
  };
}
