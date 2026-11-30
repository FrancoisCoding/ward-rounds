import { z } from 'zod';
import { fail, isSameOrigin, readJson, reply } from '@/lib/server/http';
import { extractSourceBytes } from '@/lib/server/source-extraction';
import { createSupabase } from '@/lib/server/supabase';
import {
  MAX_SOURCE_BYTES, STUDY_MATERIALS_BUCKET, sourceMimeType, type TSourceUploadTicket,
} from '@/lib/study-contract';

const receiptFields = 'id,filename,title,byte_count,replaces_id';
const sourceIdSchema = z.object({ id: z.uuid() });
const inputSchema = sourceIdSchema.extend({
  filename: z.string().trim().min(1).max(255).refine(value => !/[\x00-\x1f/\\]/.test(value)),
  title: z.string().trim().max(200).refine(value => !/[\x00-\x1f]/.test(value)),
  byteCount: z.number().int().min(1).max(MAX_SOURCE_BYTES),
  replacesId: z.uuid().nullable(),
});

function resumableEndpoint(url: string) {
  const project = new URL(url);
  const ref = project.hostname.match(/^([a-z0-9]+)\.supabase\.co$/)?.[1];
  if (ref) project.hostname = `${ref}.storage.supabase.co`;
  return new URL('/storage/v1/upload/resumable/sign', project).href;
}

export async function POST(request: Request,
  context: RouteContext<'/api/study-sets/[setId]/uploads'>) {
  if (!isSameOrigin(request)) return fail('Request origin is not allowed.', 403);
  const supabase = await createSupabase();
  if (!supabase) return fail('Sign in first.', 401);
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return fail('Sign in first.', 401);
  const { setId } = await context.params;
  if (!z.uuid().safeParse(setId).success) return fail('Study set not found.', 404);
  const input = inputSchema.safeParse(await readJson(request));
  if (!input.success) return fail('Choose a non-empty supported file up to 50 MB.', 400);
  const { id, filename, title, byteCount, replacesId } = input.data;
  const contentType = sourceMimeType(filename);
  if (!contentType) return fail('Choose a supported file type.', 415);
  const sourceTitle = title || filename.slice(0, 200);

  const { data: set, error: setError } = await supabase.from('study_sets').select('id')
    .eq('id', setId).maybeSingle();
  if (setError) return fail('Could not load the study set.', 503);
  if (!set) return fail('Study set not found.', 404);
  if (replacesId) {
    const { data: source, error } = await supabase.from('study_sources').select('id')
      .eq('id', replacesId).eq('study_set_id', setId).maybeSingle();
    if (error) return fail('Could not load the source to replace.', 503);
    if (!source) return fail('Source to replace was not found.', 404);
  }

  const { data: prior, error: priorError } = await supabase.from('study_source_uploads')
    .select(receiptFields).eq('id', id).eq('study_set_id', setId).maybeSingle();
  if (priorError) return fail('Could not check this upload. Try again.', 503);
  if (prior && (prior.filename !== filename || prior.title !== sourceTitle
    || prior.byte_count !== byteCount || prior.replaces_id !== replacesId)) {
    return fail('The file changed. Start a new upload.', 409);
  }

  const bucket = supabase.storage.from(STUDY_MATERIALS_BUCKET);
  const path = `${user.id}/${id}`;
  if (prior) {
    const { data: stored } = await bucket.info(path);
    if (stored?.size === byteCount) return reply({ id, isStored: true } satisfies TSourceUploadTicket);
  } else {
    const { error } = await supabase.from('study_source_uploads').insert({
      id, study_set_id: setId, filename, title: sourceTitle,
      byte_count: byteCount, replaces_id: replacesId,
    });
    if (error) return fail('Could not prepare this upload. Try again.', 503);
  }
  const { data, error } = await bucket.createSignedUploadUrl(path);
  const projectUrl = process.env.SUPABASE_PROJECT_URL;
  const publishableKey = process.env.SUPABASE_PUBLISHABLE_KEY;
  if (error || !data.token || !projectUrl || !publishableKey) {
    return fail('Could not authorize this upload. Try again.', 503);
  }
  return reply({
    id, path, contentType, publishableKey, token: data.token,
    endpoint: resumableEndpoint(projectUrl), isStored: false,
  } satisfies TSourceUploadTicket, 201);
}

async function readExactUpload(stream: ReadableStream<Uint8Array>, size: number) {
  const data = new Uint8Array(size);
  const reader = stream.getReader();
  let offset = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) return offset === size ? data : null;
      if (offset + value.length > size) {
        await reader.cancel();
        return null;
      }
      data.set(value, offset);
      offset += value.length;
    }
  } finally {
    reader.releaseLock();
  }
}

export async function PATCH(request: Request,
  context: RouteContext<'/api/study-sets/[setId]/uploads'>) {
  if (!isSameOrigin(request)) return fail('Request origin is not allowed.', 403);
  const supabase = await createSupabase();
  if (!supabase) return fail('Sign in first.', 401);
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return fail('Sign in first.', 401);
  const { setId } = await context.params;
  if (!z.uuid().safeParse(setId).success) return fail('Study set not found.', 404);
  const input = sourceIdSchema.safeParse(await readJson(request));
  if (!input.success) return fail('Upload not found.', 404);
  const { id } = input.data;
  const { data: upload, error: uploadError } = await supabase.from('study_source_uploads')
    .select(receiptFields).eq('id', id).eq('study_set_id', setId).maybeSingle();
  if (uploadError) return fail('Could not check this upload. Try again.', 503);
  if (!upload) return fail('Upload not found.', 404);

  const findSource = () => supabase.from('study_sources').select('id').eq('id', id)
    .eq('study_set_id', setId).maybeSingle();
  const persisted = await findSource();
  if (persisted.error) return fail('Could not check whether the source was saved.', 503);
  if (persisted.data) return reply({ id });

  const path = `${user.id}/${id}`;
  const bucket = supabase.storage.from(STUDY_MATERIALS_BUCKET);
  let bytes;
  try {
    const { data, error } = await bucket.download(path, undefined, {
      signal: AbortSignal.timeout(40_000),
    }).asStream();
    if (error || !data) return fail('The upload is incomplete. Retry the file upload.', 409);
    bytes = await readExactUpload(data, upload.byte_count);
  } catch {
    return fail('Could not read the upload from storage. Try again.', 503);
  }
  if (!bytes) return fail('The file size changed. Start a new upload.', 409);
  let extracted;
  try {
    extracted = await extractSourceBytes(upload.filename, bytes);
  } catch {
    return fail('Could not read this file. Try a supported file or a shorter excerpt.', 422);
  }
  const textLength = extracted.sections.reduce((length, item) => length + (item.body?.length ?? 0), 0);
  if (textLength > 500_000) return fail('Choose a shorter excerpt.', 422);
  const { error } = await supabase.rpc('save_study_source', {
    source_id: id, set_id: setId, source_title: upload.title, source_kind: extracted.kind,
    source_path: path, sections: extracted.sections, replaces_id: upload.replaces_id,
  });
  if (error) {
    if ((await findSource()).data) return reply({ id });
    if (error.code === 'P0002') return fail('Source to replace was not found.', 404);
    return fail('Could not save the source. Try again.', 503);
  }
  return reply({ id }, 201);
}
