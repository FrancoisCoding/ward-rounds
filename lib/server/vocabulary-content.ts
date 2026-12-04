import { randomUUID } from 'node:crypto';
import { zipSync, strToU8 } from 'fflate';
import { noteCards, type TVocabularyNote, type TActivityAction } from '../study-activities';
import { ActivityError, type TStoredActivity } from './activity-store';
import type { IDatabaseTransaction } from './database-query';

/** Read a private card for ungraded browsing without touching its review or reveal state. */
export async function previewVocabulary(connection: IDatabaseTransaction, owner: string,
  activity: TStoredActivity, cardId: string) {
  if (activity.payload?.kind !== 'vocabulary') throw new ActivityError('Deck not found.', 404);
  const result = await connection.query<{ front: string; back: string; note_id: string }>(
    'SELECT front,back,note_id FROM vocabulary_cards WHERE owner_id=$1 AND activity_id=$2 AND id=$3',
    [owner, activity.id, cardId],
  );
  const card = result.rows[0];
  const note = activity.payload.notes.find((item) => item.id === card?.note_id);
  if (!card || !note) throw new ActivityError('Card not found.', 404);
  return { front: card.front, back: card.back, context: note.context, references: note.references };
}

/** Persist prompt variants with independent review state. */
export async function insertVocabularyCards(
  connection: IDatabaseTransaction,
  owner: string,
  activity: Pick<TStoredActivity, 'id' | 'variants'>,
  notes: TVocabularyNote[],
) {
  for (const note of notes)
    for (const card of noteCards(note, activity.variants)) {
      await connection.query(
        `INSERT INTO vocabulary_cards
      (id,owner_id,activity_id,note_id,kind,front,back) VALUES($1,$2,$3,$4,$5,$6,$7)
      ON CONFLICT(activity_id,note_id,kind) DO NOTHING`,
        [randomUUID(), owner, activity.id, note.id, card.kind, card.front, card.back],
      );
    }
}

/** Edit one concept without resetting unrelated cards or metadata-only schedules. */
export async function editVocabulary(
  connection: IDatabaseTransaction,
  owner: string,
  activity: TStoredActivity,
  action: TActivityAction,
) {
  const payload = activity.payload;
  if (
    payload?.kind !== 'vocabulary' ||
    (action.action !== 'note' && action.action !== 'delete_note')
  ) {
    throw new ActivityError('Choose an available note.', 400);
  }
  if (action.revision !== activity.revision)
    throw new ActivityError('Deck changed. Reload before saving.');
  const id = action.action === 'note' ? action.note.id : action.noteId;
  const previous = payload.notes.find((note) => note.id === id);
  if (!previous) throw new ActivityError('Note not found.', 404);
  if (action.action === 'delete_note') {
    payload.notes = payload.notes.filter((note) => note.id !== id);
    await connection.query(
      'DELETE FROM vocabulary_cards WHERE owner_id=$1 AND activity_id=$2 AND note_id=$3',
      [owner, activity.id, id],
    );
  } else {
    const note = { ...action.note, references: previous.references };
    if (
      activity.variants.includes('cloze') &&
      previous.cloze &&
      note.cloze.split('{{answer}}').length !== 2
    ) {
      throw new ActivityError('Keep exactly one {{answer}} marker in the cloze prompt.', 400);
    }
    const changed = ['term', 'definition', 'context', 'cloze'].some(
      (key) => previous[key as keyof TVocabularyNote] !== note[key as keyof TVocabularyNote],
    );
    payload.notes = payload.notes.map((item) => (item.id === id ? note : item));
    await insertVocabularyCards(connection, owner, activity, [note]);
    for (const card of noteCards(note, activity.variants)) {
      await connection.query(
        `UPDATE vocabulary_cards SET front=$4,back=$5,
        schedule=CASE WHEN $6 THEN NULL ELSE schedule END,
        due_at=CASE WHEN $6 THEN now() ELSE due_at END,
        revision=revision+CASE WHEN $6 THEN 1 ELSE 0 END,
        state_version=state_version+CASE WHEN $6 THEN 1 ELSE 0 END,
        reveal_token=CASE WHEN $6 THEN NULL ELSE reveal_token END,
        buried_day=CASE WHEN $6 THEN NULL ELSE buried_day END
        WHERE owner_id=$1 AND activity_id=$2 AND note_id=$3 AND kind=$7`,
        [owner, activity.id, id, card.front, card.back, changed, card.kind],
      );
    }
  }
  await connection.query(
    `UPDATE study_activities SET payload=$3::jsonb,revision=revision+1
    WHERE id=$1 AND owner_id=$2`,
    [activity.id, owner, JSON.stringify(payload)],
  );
  return { saved: true };
}

function escape(text: string) {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
    .replace(/\r?\n/g, '<br>');
}
function row(fields: string[]) {
  return fields.map((field) => '"' + field.replaceAll('"', '""') + '"').join('\t');
}

/** Export plain source-referenced content for built-in Anki note types, without schedules. */
export function exportVocabulary(activity: TStoredActivity) {
  if (activity.payload?.kind !== 'vocabulary') throw new ActivityError('Deck not ready.', 409);
  const basic: string[] = [];
  const cloze: string[] = [];
  for (const note of activity.payload.notes) {
    const references = note.references.map((ref) => escape(ref.sourceTitle + ' - ' + ref.label));
    const extra = [escape(note.context), ...references].filter(Boolean).join('<br>');
    const tags = note.tags.map((tag) => tag.replace(/[^\p{L}\p{N}_-]/gu, '_')).join(' ');
    for (const card of noteCards(note, activity.variants)) {
      if (card.kind === 'cloze') {
        const literal = (value: string) =>
          escape(value).replaceAll('{', '&#123;').replaceAll('}', '&#125;');
        const text = note.cloze
          .split('{{answer}}')
          .map(literal)
          .join('{{c1::' + literal(note.term).replaceAll('::', '&#58;&#58;') + '}}');
        cloze.push(row([text, escape(note.definition) + '<br>' + extra, tags]));
      } else basic.push(row([escape(card.front), escape(card.back) + '<br>' + extra, tags]));
    }
  }
  const header = (type: string) =>
    '#separator:Tab\n#html:true\n#notetype:' + type + '\n#tags column:3\n';
  return zipSync({
    'Basic.txt': strToU8(header('Basic') + basic.join('\n') + '\n'),
    'Cloze.txt': strToU8(header('Cloze') + cloze.join('\n') + '\n'),
    'README.txt': strToU8(
      'Import each nonempty text file with Anki File > Import.\n' +
        'Use built-in Basic (Front, Back) or Cloze (Text, Extra); column 3 is Tags.\n' +
        'Enable HTML. Content is escaped, with controlled line breaks.\n' +
        'Anki matches duplicates by the first field. Unchanged exports may update notes; ' +
        'edited prompts can create new notes. No add-on is required.\n' +
        'Ward Rounds schedules and review history do not transfer or sync.\n',
    ),
  });
}
