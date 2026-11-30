import { randomUUID } from 'node:crypto';
import type { Pool } from 'pg';
import type { TDifficulty } from '../quiz-contract';
import { GeminiRequestError, generateQuiz, type IGenerationSource } from './quiz-generation';

const MAX_VISUAL_BYTES = 12 * 1024 * 1024;
const MAX_EXTRACTED_TEXT = 450_000;
const imageTypes = ['image/jpeg', 'image/png', 'image/webp'];
const documentTypes: Record<string, string> = {
  pdf: 'application/pdf',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
};

interface IClaim {
  id: string;
  owner_id: string;
  source_ids: string[];
  storage_tokens: Record<string, string>;
  difficulty: TDifficulty;
  attempts: number;
}

interface ISourceRow extends IGenerationSource {
  kind: string;
  object_path: string | null;
}

class SourceReadError extends Error {}

async function readAttachment(response: Response, limit: number) {
  if (!response.body || Number(response.headers.get('content-length')) > limit) {
    await response.body?.cancel();
    throw new SourceReadError('Select files totaling 12 MB or less for one quiz.');
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > limit) {
        await reader.cancel();
        throw new SourceReadError('Select files totaling 12 MB or less for one quiz.');
      }
      chunks.push(value);
    }
    return Buffer.concat(chunks, size);
  } finally {
    reader.releaseLock();
  }
}

async function loadSources(database: Pick<Pool, 'query'>, claim: IClaim, supabaseUrl: string,
  fetcher: typeof fetch): Promise<IGenerationSource[]> {
  const result = await database.query<{ characters: number; sources: ISourceRow[] }>(`
    with budget as materialized (
      select coalesce(sum(length(body)), 0)::integer as characters
      from public.study_source_sections where source_id = any($1::uuid[]) and owner_id = $2
    ), materials as (
      select source.id, source.title, source.kind, source.object_path, selected.ordering,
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
  const { characters, sources: rows } = result.rows[0];
  if (characters > MAX_EXTRACTED_TEXT) {
    throw new SourceReadError('Select fewer sources or shorter excerpts for one quiz.');
  }
  if (rows.length !== claim.source_ids.length || rows.some(source => !source.sections.length)) {
    throw new SourceReadError('A source is unavailable. Check the source list and try again.');
  }

  const sources: IGenerationSource[] = [];
  let attachmentBytes = 0;
  for (const row of rows) {
    const { kind, object_path, ...source } = row;
    if (kind !== 'text') {
      const token = claim.storage_tokens[source.id];
      if (!token || object_path !== `${claim.owner_id}/${source.id}`) {
        throw new SourceReadError('An original source is unavailable. Replace it and try again.');
      }
      const endpoint = new URL(`/storage/v1/object/sign/study-materials/${object_path}`,
        supabaseUrl);
      endpoint.searchParams.set('token', token);
      const response = await fetcher(endpoint, { redirect: 'error', signal: AbortSignal.timeout(
        12_000,
      ) });
      if (!response.ok) {
        if (response.status >= 500) throw new GeminiRequestError(response.status);
        throw new SourceReadError('An original file is unavailable. Start a new generation.');
      }
      const receivedType = response.headers.get('content-type')?.split(';')[0] ?? '';
      const mimeType = kind === 'image' && imageTypes.includes(receivedType)
        ? receivedType : documentTypes[kind];
      if (!mimeType) throw new SourceReadError('A source file has an unsupported format.');
      const bytes = await readAttachment(response, MAX_VISUAL_BYTES - attachmentBytes);
      attachmentBytes += bytes.length;
      source.attachment = { mimeType, data: bytes.toString('base64') };
    }
    sources.push(source);
  }
  return sources;
}

export async function processNextQuiz(options: {
  database: Pick<Pool, 'query'>;
  supabaseUrl: string;
  apiKey: string;
  model: string;
  fetcher?: typeof fetch;
}) {
  const { database, apiKey, model, supabaseUrl, fetcher = fetch } = options;
  const lease = randomUUID();
  await database.query(`
    update public.quiz_generation_jobs set status = 'failed',
      error_message = 'Generation was interrupted. Try again.', lease_id = null,
      lease_expires_at = null, storage_tokens = '{}', updated_at = now()
    where status = 'processing' and lease_expires_at <= now() and attempts >= 3
  `);
  const claim = (await database.query<IClaim>(`
    with next_job as (
      select id from public.quiz_generation_jobs
      where (status = 'queued' and available_at <= now())
        or (status = 'processing' and lease_expires_at <= now())
      order by available_at, created_at
      limit 1 for update skip locked
    )
    update public.quiz_generation_jobs job set status = 'processing', lease_id = $1,
      lease_expires_at = now() + interval '10 minutes', attempts = job.attempts + 1,
      updated_at = now()
    from next_job where job.id = next_job.id
    returning job.id, job.owner_id, job.source_ids, job.storage_tokens, job.difficulty, job.attempts
  `, [lease])).rows[0];
  if (!claim) return false;
  try {
    const sources = await loadSources(database, claim, supabaseUrl, fetcher);
    const quiz = await generateQuiz({ sources, difficulty: claim.difficulty, apiKey, model,
      fetcher });
    await database.query(`
      update public.quiz_generation_jobs set status = 'completed', quiz = $3,
        lease_id = null, lease_expires_at = null, storage_tokens = '{}', updated_at = now()
      where id = $1 and lease_id = $2 and status = 'processing'
    `, [claim.id, lease, JSON.stringify(quiz)]);
  } catch (error) {
    const transient = error instanceof GeminiRequestError
      ? error.status === 429 || error.status >= 500
      : error instanceof TypeError || (error instanceof Error && error.name === 'TimeoutError');
    const retry = transient && claim.attempts < 3;
    const message = error instanceof SourceReadError ? error.message : transient
      ? 'Gemini is temporarily unavailable. Try again in a few minutes.'
      : 'Could not verify a grounded quiz. Try again with clearer material or fewer sources.';
    await database.query(`
      update public.quiz_generation_jobs set status = $3, error_message = $4,
        available_at = now() + ($5::integer * interval '1 second'), lease_id = null,
        lease_expires_at = null,
        storage_tokens = case when $3 = 'queued' then storage_tokens else '{}'::jsonb end,
        updated_at = now()
      where id = $1 and lease_id = $2 and status = 'processing'
    `, [claim.id, lease, retry ? 'queued' : 'failed', retry ? null : message,
      20 * (2 ** (claim.attempts - 1))]);
  }
  return true;
}
