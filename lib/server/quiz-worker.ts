import { prepareGenerationSources } from './quiz-context';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import type { IDatabaseQuery } from './database-query';
import { adaptiveQuizContextSchema, type IAdaptiveQuizContext, type TDifficulty } from '../quiz-contract';
import {
  GeminiRequestError, QuizQualityError, generateQuiz, isTemporaryGeminiError,
  type IGenerationSource,
} from './quiz-generation';
const MAX_EXTRACTED_TEXT = 450_000;

interface IClaim {
  id: string;
  owner_id: string;
  source_ids: string[];
  difficulty: TDifficulty;
  attempts: number;
  adaptive_context: IAdaptiveQuizContext | null;
}

export class SourceReadError extends Error {}

export async function loadGenerationSources(database: IDatabaseQuery,
  claim: Pick<IClaim, 'source_ids' | 'owner_id'>) {
  const result = await database.query<{ characters: number; sources: IGenerationSource[] }>(`
    with budget as materialized (
      select coalesce(sum(length(body)), 0)::integer as characters
      from public.study_source_sections where source_id = any($1::uuid[]) and owner_id = $2
    ), materials as (
      select source.id, source.title, selected.ordering,
        coalesce(jsonb_agg(jsonb_build_object(
          'position', section.position, 'label', section.label,
          'body', section.body, 'status', section.status
        ) order by section.position) filter (where section.position is not null), '[]') as sections
      from unnest($1::uuid[]) with ordinality as selected(id, ordering)
      join public.study_sources source on source.id = selected.id and source.owner_id = $2
      left join public.study_source_sections section on section.source_id = source.id
        and section.owner_id = source.owner_id
      where (select characters from budget) <= $3::integer
      group by selected.ordering, source.id
    )
    select characters, coalesce(
      (select jsonb_agg(to_jsonb(materials) - 'ordering' order by ordering) from materials), '[]'
    ) as sources from budget
  `, [claim.source_ids, claim.owner_id, MAX_EXTRACTED_TEXT]);
  const { characters, sources } = result.rows[0];
  const materials = z.array(z.object({
    id: z.uuid(), title: z.string(), sections: z.array(z.object({
      position: z.number().int().positive(), label: z.string(),
      body: z.string().nullable(), status: z.string(),
    })),
  })).safeParse(sources);
  if (!materials.success) throw new SourceReadError('The saved source text could not be read.');
  const rows = prepareGenerationSources(materials.data);
  if (characters > MAX_EXTRACTED_TEXT) {
    throw new SourceReadError('Select fewer sources or shorter excerpts for one quiz.');
  }
  if (rows.length !== claim.source_ids.length || rows.some(source => !source.sections.length)) {
    throw new SourceReadError('A source is unavailable. Check the source list and try again.');
  }

  if (!rows.some(source => source.sections.some(section => section.body?.trim()))) {
    throw new SourceReadError('Select at least one source with readable extracted text. Review flagged sections or add a transcript.');
  }
  return rows;
}

export async function processNextQuiz(options: {
  database: IDatabaseQuery;
  apiKey: string;
  model: string;
  fetcher?: typeof fetch;
  target?: { id: string; ownerId: string; setId: string };
}) {
  const { database, apiKey, model, fetcher = fetch, target } = options;
  const lease = randomUUID();
  const scope = [target?.id ?? null, target?.ownerId ?? null, target?.setId ?? null];
  await database.query(`
    update public.quiz_generation_jobs set status = 'failed',
      error_message = 'Generation was interrupted. Try again.', lease_id = null,
      lease_expires_at = null, storage_tokens = '{}', updated_at = now()
    where status = 'processing' and lease_expires_at <= now() and attempts >= 3
      and ($1::uuid is null or (id = $1 and owner_id = $2 and study_set_id = $3))
  `, scope);
  const claim = (await database.query<IClaim>(`
    with next_job as (
      select id from public.quiz_generation_jobs
      where ((status = 'queued' and available_at <= now())
        or (status = 'processing' and lease_expires_at <= now()))
        and ($2::uuid is null or (id = $2 and owner_id = $3 and study_set_id = $4))
      order by available_at, created_at
      limit 1 for update skip locked
    )
    update public.quiz_generation_jobs job set status = 'processing', lease_id = $1,
      lease_expires_at = now() + interval '2 minutes', attempts = job.attempts + 1,
      updated_at = now()
    from next_job where job.id = next_job.id
    returning job.id, job.owner_id, job.source_ids, job.difficulty, job.attempts,
      job.adaptive_context
  `, [lease, ...scope])).rows[0];
  if (!claim) return false;
  try {
    const sources = await loadGenerationSources(database, claim);
    const adaptiveResult = adaptiveQuizContextSchema.nullable().safeParse(claim.adaptive_context);
    if (!adaptiveResult.success) throw new SourceReadError('The saved rematch context is invalid.');
    const adaptive = adaptiveResult.data;
    const material = adaptive ? sources.map(source => ({
      ...source, sections: source.sections.filter(section =>
        adaptive.sourceSections.some(reference => reference.sourceId === source.id
          && Math.abs(reference.position - section.position) <= 1)),
    })).filter(source => source.sections.some(section => section.body?.trim())) : sources;
    if (!material.length) throw new SourceReadError('No readable source sections for this rematch.');
    const attemptModel = model === 'gemini-flash-latest' && claim.attempts > 1
      ? 'gemini-3.5-flash-lite' : model;
    const quiz = await generateQuiz({
      sources: material, difficulty: claim.difficulty, apiKey, model: attemptModel, fetcher,
      adaptive, compact: claim.attempts > 1,
    });
    await database.query(`
      update public.quiz_generation_jobs set status = 'completed', quiz = $3,
        lease_id = null, lease_expires_at = null, storage_tokens = '{}', updated_at = now()
      where id = $1 and lease_id = $2 and status = 'processing'
    `, [claim.id, lease, JSON.stringify(quiz)]);
  } catch (error) {
    const transient = error instanceof Error && isTemporaryGeminiError(error);
    const quality = error instanceof QuizQualityError;
    const retry = (transient || quality) && claim.attempts < 3;
    const message = error instanceof SourceReadError ? error.message : transient
      ? 'Gemini is temporarily unavailable. Try again in a few minutes.'
      : error instanceof GeminiRequestError
        ? 'Gemini rejected this generation request. Try again later.'
      : quality ? 'Gemini returned no questions with verifiable answers and citations. '
          + 'Retry generation or add notes with more detail.'
        : 'Quiz generation was interrupted. Retry this quiz.';
    await database.query(`
      update public.quiz_generation_jobs set status = $3, error_message = $4,
        available_at = now() + ($5::integer * interval '1 second'), lease_id = null,
        lease_expires_at = null,
        storage_tokens = '{}',
        updated_at = now()
      where id = $1 and lease_id = $2 and status = 'processing'
    `, [claim.id, lease, retry ? 'queued' : 'failed', retry ? null : message,
      20 * (2 ** (claim.attempts - 1))]);
  }
  return true;
}
