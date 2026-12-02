import { randomUUID } from 'node:crypto';
import { activityTransaction, readActivity } from './activity-store';
import { loadGenerationSources } from './quiz-worker';
import { batchQuizSources } from './quiz-context';
import { generateActivityBatch } from './activity-generation';
import { insertVocabularyCards } from './vocabulary-content';
import type { IDatabaseQuery, ITransactionalDatabase } from './database-query';

/** Claim and checkpoint a single source batch so interruptions cannot discard earlier work. */
export async function processNextActivity(options: {
  database: IDatabaseQuery & ITransactionalDatabase; apiKey: string; model: string;
  fetcher?: typeof fetch; target?: { id: string; owner: string };
}) {
  const { database, apiKey, model, fetcher, target } = options;
  const lease = randomUUID();
  const claimed = await database.query<{ id: string; owner_id: string; source_ids: string[];
    batch_cursor: number; attempts: number }>(`WITH next_job AS (
      SELECT id FROM study_activities WHERE
      ((status='queued' AND available_at<=now()) OR
       (status='processing' AND lease_expires_at<=now()))
      AND ($2::uuid IS NULL OR (id=$2 AND owner_id=$3))
      ORDER BY available_at,created_at LIMIT 1 FOR UPDATE SKIP LOCKED)
    UPDATE study_activities job SET status='processing',lease_id=$1,
      lease_expires_at=now()+interval '90 seconds',attempts=attempts+1
    FROM next_job WHERE job.id=next_job.id
    RETURNING job.id,job.owner_id,job.source_ids,job.batch_cursor,job.attempts`,
  [lease, target?.id ?? null, target?.owner ?? null]);
  const claim = claimed.rows[0];
  if (!claim) return false;
  try {
    const activity = await activityTransaction(database, claim.owner_id,
      connection => readActivity(connection, claim.owner_id, claim.id));
    const sources = await loadGenerationSources(database, claim);
    const batches = batchQuizSources(sources);
    const batch = batches[claim.batch_cursor];
    if (!batch) throw new Error('Selected source text is unavailable.');
    const prior = activity.payload;
    const priorNotes = prior?.kind === 'vocabulary' ? prior.notes : [];
    const priorCases = prior?.kind === 'scenario' ? prior.cases : [];
    const maximum = activity.kind === 'vocabulary' ? 200 : 26;
    const targetCount = Math.ceil(maximum / batches.length);
    const generated = await generateActivityBatch({ kind: activity.kind,
      difficulty: activity.difficulty, sources: batch, apiKey, model, fetcher,
      excluded: [...activity.exclude_terms, ...priorNotes.map(note => note.term)], target: targetCount });
    await activityTransaction(database, claim.owner_id, async connection => {
      const current = await connection.query<{ status: string; lease_id: string }>(
        'SELECT status,lease_id FROM study_activities WHERE id=$1 FOR UPDATE', [claim.id]);
      if (current.rows[0].status !== 'processing' || current.rows[0].lease_id !== lease) return;
      const coverage = [...(prior?.coverage ?? []), ...generated.payload.coverage];
      const payload = generated.payload.kind === 'vocabulary' ? { ...generated.payload,
        notes: [...priorNotes, ...generated.payload.notes].slice(0, 200), coverage }
        : { ...generated.payload, cases: [...priorCases, ...generated.payload.cases].slice(0, 26), coverage };
      const isLast = claim.batch_cursor + 1 === batches.length;
      const count = payload.kind === 'vocabulary' ? payload.notes.length : payload.cases.length;
      if (isLast && !count) throw new Error('No source-grounded content could be verified.');
      if (isLast && count >= maximum) coverage.push('Generation limit reached. Generate another batch for remaining concepts.');
      if (payload.kind === 'vocabulary') {
        if (generated.payload.kind === 'vocabulary') await insertVocabularyCards(connection,
          claim.owner_id, activity, generated.payload.notes.slice(0, Math.max(0, 200 - priorNotes.length)));
        for (const note of generated.payload.kind === 'vocabulary' ? generated.payload.notes : []) {
          if (activity.variants.includes('cloze') && !note.cloze) {
            coverage.push('Cloze skipped for ' + note.term + ': no supported unambiguous prompt.');
          }
        }
      }
      await connection.query(`UPDATE study_activities SET payload=$3::jsonb,title=$4,
        batch_cursor=batch_cursor+1,attempts=0,status=$5,lease_id=NULL,lease_expires_at=NULL,
        error_message=NULL WHERE id=$1 AND lease_id=$2`,
      [claim.id, lease, JSON.stringify(payload), generated.title,
        isLast ? 'completed' : 'queued']);
    });
  } catch {
    await database.query(`UPDATE study_activities SET status=$3,
      error_message=CASE WHEN $3='failed' THEN
        'Could not verify this batch. Retry generation or add clearer source text.' ELSE NULL END,
      lease_id=NULL,lease_expires_at=NULL,available_at=now()+interval '5 seconds'
      WHERE id=$1 AND lease_id=$2 AND status='processing'`,
    [claim.id, lease, claim.attempts >= 3 ? 'failed' : 'queued']);
  }
  return true;
}
