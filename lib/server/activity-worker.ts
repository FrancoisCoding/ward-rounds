import { setTimeout } from 'node:timers/promises';
import { vocabularyConceptKey } from '../study-activities';
import { randomUUID } from 'node:crypto';
import { activityTransaction, readActivity } from './activity-store';
import { isTemporaryGeminiError } from './quiz-generation';
import { loadGenerationSources, SourceReadError } from './quiz-worker';
import { batchQuizSources } from './quiz-context';
import { generateActivityBatch } from './activity-generation';
import { insertVocabularyCards } from './vocabulary-content';
import type { IDatabaseQuery, ITransactionalDatabase } from './database-query';

/** Claim and checkpoint a single source batch so interruptions cannot discard earlier work. */
export async function processNextActivity(options: {
  database: IDatabaseQuery & ITransactionalDatabase;
  apiKey: string;
  model: string;
  fetcher?: typeof fetch;
  target?: { id: string; owner: string };
}) {
  const { database, apiKey, model, fetcher, target } = options;
  const lease = randomUUID();
  const claimed = await database.query<{
    id: string;
    owner_id: string;
    source_ids: string[];
    batch_cursor: number;
    attempts: number;
  }>(
    `WITH next_job AS (
      SELECT id FROM study_activities WHERE
      ((status='queued' AND available_at<=now()) OR
       (status='processing' AND lease_expires_at<=now()))
      AND ($2::uuid IS NULL OR (id=$2 AND owner_id=$3))
      ORDER BY available_at,created_at LIMIT 1 FOR UPDATE SKIP LOCKED)
    UPDATE study_activities job SET status='processing',lease_id=$1,
      lease_expires_at=now()+interval '90 seconds',attempts=attempts+1
    FROM next_job WHERE job.id=next_job.id
    RETURNING job.id,job.owner_id,job.source_ids,job.batch_cursor,job.attempts`,
    [lease, target?.id ?? null, target?.owner ?? null],
  );
  const claim = claimed.rows[0];
  if (!claim) return false;
  let batchCount = 0;
  try {
    const activity = await activityTransaction(database, claim.owner_id, (connection) =>
      readActivity(connection, claim.owner_id, claim.id),
    );
    const sources = await loadGenerationSources(database, claim);
    const batches = batchQuizSources(sources);
    batchCount = batches.length;
    const batch = batches[claim.batch_cursor];
    if (!batch) throw new Error('Selected source text is unavailable.');
    const prior = activity.payload;
    const priorNotes = prior?.kind === 'vocabulary' ? prior.notes : [];
    const priorCases = prior?.kind === 'scenario' ? prior.cases : [];
    const maximum = activity.kind === 'vocabulary' ? 200 : 26;
    const sections = sources.reduce((sum, source) => sum + source.sections.filter(section => section.body?.trim()).length, 0);
    const goal =
      activity.kind === 'vocabulary'
        ? Math.min(200, Math.max(12, sections * 3))
        : Math.min(26, Math.max(1, Math.ceil(sections / 6)));
    const targetCount = Math.max(
      1,
      Math.floor(goal / batches.length) + Number(claim.batch_cursor < goal % batches.length),
    );
    const generated = await generateActivityBatch({
      kind: activity.kind,
      difficulty: activity.difficulty,
      sources: batch,
      apiKey,
      model:
        model === 'gemini-flash-latest' && claim.attempts > 1 ? 'gemini-3.5-flash-lite' : model,
      fetcher,
      excluded: [...activity.exclude_terms, ...priorNotes.map(vocabularyConceptKey)],
      target: targetCount,
    });
    await activityTransaction(database, claim.owner_id, async (connection) => {
      const current = await connection.query<{ status: string; lease_id: string }>(
        'SELECT status,lease_id FROM study_activities WHERE id=$1 FOR UPDATE',
        [claim.id],
      );
      if (current.rows[0].status !== 'processing' || current.rows[0].lease_id !== lease) return;
      const coverage = [...(prior?.coverage ?? []), ...generated.payload.coverage];
      if (claim.batch_cursor === 0)
        for (const source of sources) {
          const unreadable = source.sections.filter((section) => !section.body?.trim()).length;
          if (unreadable)
            coverage.push(
              source.title +
                ': ' +
                unreadable +
                ' sections had no reliable extracted text and were not used. Review the original or add a transcript.',
            );
        }
      const generatedCount =
        generated.payload.kind === 'vocabulary'
          ? generated.payload.notes.length
          : generated.payload.cases.length;
      if (!generatedCount)
        coverage.push('No verified items in source batch ' + (claim.batch_cursor + 1) + '.');
      const preparedCases =
        generated.payload.kind === 'scenario'
          ? generated.payload.cases.map((item, index) => {
              const title = 'Patient scenario ' + (priorCases.length + index + 1);
              return {
                ...item,
                title,
                questions: item.questions.map((question) => ({
                  ...question,
                  ...(question.caseStudy ? { caseStudy: { ...question.caseStudy, title } } : {}),
                })),
              };
            })
          : [];
      const payload =
        generated.payload.kind === 'vocabulary'
          ? {
              ...generated.payload,
              notes: [...priorNotes, ...generated.payload.notes].slice(0, 200),
              coverage,
            }
          : {
              ...generated.payload,
              cases: [...priorCases, ...preparedCases].slice(0, 26),
              coverage,
            };
      const isLast = claim.batch_cursor + 1 === batches.length;
      const count = payload.kind === 'vocabulary' ? payload.notes.length : payload.cases.length;
      if (isLast && !count) throw new Error('No source-grounded content could be verified.');
      if (isLast && count >= maximum)
        coverage.push('Generation limit reached. Generate another batch for remaining concepts.');
      if (payload.kind === 'vocabulary') {
        if (generated.payload.kind === 'vocabulary')
          await insertVocabularyCards(
            connection,
            claim.owner_id,
            activity,
            generated.payload.notes.slice(0, Math.max(0, 200 - priorNotes.length)),
          );
        for (const note of generated.payload.kind === 'vocabulary' ? generated.payload.notes : []) {
          if (activity.variants.includes('cloze') && !note.cloze) {
            coverage.push('Cloze skipped for ' + note.term + ': no supported unambiguous prompt.');
          }
        }
      }
      await connection.query(
        `UPDATE study_activities SET payload=$3::jsonb,title=$4,
        batch_cursor=batch_cursor+1,attempts=0,status=$5,lease_id=NULL,lease_expires_at=NULL,
        error_message=NULL WHERE id=$1 AND lease_id=$2`,
        [
          claim.id,
          lease,
          JSON.stringify(payload),
          activity.kind === 'scenario' ? 'Patient scenarios' : generated.title,
          isLast ? 'completed' : 'queued',
        ],
      );
    });
  } catch (error) {
    const message =
      error instanceof SourceReadError
        ? error.message
        : error instanceof Error && isTemporaryGeminiError(error)
          ? 'Gemini is temporarily unavailable. Saved source batches are safe; retry later.'
          : 'Could not verify this batch. Retry generation or add clearer source text.';
    if (claim.attempts >= 3 && batchCount > 0) {
      await activityTransaction(database, claim.owner_id, async (connection) => {
        const activity = await readActivity(connection, claim.owner_id, claim.id);
        const payload =
          activity.payload ??
          (activity.kind === 'vocabulary'
            ? { kind: 'vocabulary' as const, notes: [], coverage: [] }
            : { kind: 'scenario' as const, cases: [], coverage: [] });
        payload.coverage.push(
          'Source batch ' + (claim.batch_cursor + 1) + ' was omitted: ' + message,
        );
        const count = payload.kind === 'vocabulary' ? payload.notes.length : payload.cases.length;
        const last = claim.batch_cursor + 1 >= batchCount;
        const status = last ? (count ? 'completed' : 'failed') : 'queued';
        await connection.query(
          `UPDATE study_activities SET payload=$3::jsonb,status=$4,
          batch_cursor=$5,attempts=0,lease_id=NULL,lease_expires_at=NULL,error_message=$6,
          available_at=now() WHERE id=$1 AND lease_id=$2 AND status='processing'`,
          [
            claim.id,
            lease,
            JSON.stringify(payload),
            status,
            status === 'failed' ? 0 : claim.batch_cursor + 1,
            status === 'failed' ? message : null,
          ],
        );
      });
      return true;
    }
    await database.query(
      `UPDATE study_activities SET status=$3,
      error_message=CASE WHEN $3='failed' THEN $4 ELSE NULL END,
      lease_id=NULL,lease_expires_at=NULL,available_at=now()+interval '5 seconds'
      WHERE id=$1 AND lease_id=$2 AND status='processing'`,
      [claim.id, lease, claim.attempts >= 3 ? 'failed' : 'queued', message],
    );
  }
  return true;
}

/** Drain up to eight source batches with three provider attempts per batch. */
export async function drainActivity(
  options: Parameters<typeof processNextActivity>[0] & {
    target: { id: string; owner: string };
  },
) {
  const deadline = Date.now() + 240_000;
  for (let attempt = 0; attempt < 24 && Date.now() < deadline; attempt++) {
    await processNextActivity(options);
    const next = await options.database.query<{ status: string; delay: number }>(
      `
      SELECT status,greatest(0,ceil(extract(epoch FROM (available_at-now()))*1000))::int AS delay
      FROM study_activities WHERE id=$1 AND owner_id=$2`,
      [options.target.id, options.target.owner],
    );
    if (next.rows[0]?.status !== 'queued') return;
    if (next.rows[0].delay) await setTimeout(next.rows[0].delay);
  }
  await options.database.query(
    `UPDATE study_activities SET status='failed',
    error_message='Generation reached its hosting time budget. Retry to continue saved source batches.'
    WHERE id=$1 AND owner_id=$2 AND status='queued'`,
    [options.target.id, options.target.owner],
  );
}
