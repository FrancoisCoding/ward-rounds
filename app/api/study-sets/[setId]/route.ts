import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { fail, isSameOrigin, readBody, readJson, reply } from '@/lib/server/http';
import { extractFile, extractNote } from '@/lib/server/source-extraction';
import { createSupabase } from '@/lib/server/supabase';
import {
  INLINE_SOURCE_BYTES, MAX_NOTE_LENGTH, STUDY_MATERIALS_BUCKET,
  sourceRenameSchema, sourceSelectionSchema, sourceTitleSchema,
} from '@/lib/study-contract';

const sourceFields = 'id,title,kind,is_selected,study_source_sections(position,label,status,has_text)';
const sourceUpdate = z.union([
  sourceRenameSchema,
  sourceSelectionSchema.extend({ id: z.uuid() }).strict(),
]);
const noteText = z.string().trim().min(1).max(MAX_NOTE_LENGTH)
  .refine(value => !value.includes('\0'));

export async function GET(_request: Request, context: RouteContext<'/api/study-sets/[setId]'>) {
  const { setId } = await context.params;
  const supabase = await createSupabase();
  if (!supabase || !(await supabase.auth.getUser()).data.user) return fail('Sign in first.', 401);
  if (!z.uuid().safeParse(setId).success) return fail('Study set not found.', 404);

  const { data, error } = await supabase.from('study_sets')
    .select(`id,title,created_at,study_sources(${sourceFields})`)
    .eq('id', setId).order('created_at', { referencedTable: 'study_sources' }).maybeSingle();
  if (error) return fail('Could not load study materials.', 503);
  return data ? reply(data) : fail('Study set not found.', 404);
}

export async function POST(request: Request, context: RouteContext<'/api/study-sets/[setId]'>) {
  if (!isSameOrigin(request)) return fail('Request origin is not allowed.', 403);
  const supabase = await createSupabase();
  if (!supabase) return fail('Sign in first.', 401);
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return fail('Sign in first.', 401);
  const { setId } = await context.params;
  if (!z.uuid().safeParse(setId).success) return fail('Study set not found.', 404);
  const { data: set, error: setError } = await supabase.from('study_sets').select('id')
    .eq('id', setId).maybeSingle();
  if (setError) return fail('Could not load the study set.', 503);
  if (!set) return fail('Study set not found.', 404);

  if (!request.headers.get('content-type')?.startsWith('multipart/form-data;')) {
    return fail('Send a file or pasted notes.', 415);
  }
  const body = await readBody(request, INLINE_SOURCE_BYTES + 64 * 1024);
  if (!body) return fail('Use the chunked upload for files above 6 MB.', 413);
  const form = await body.formData().catch(() => null);
  if (!form) return fail('Choose a supported file or paste your notes.', 400);
  const fileValue = form.get('file');
  const file = fileValue instanceof File ? fileValue : null;
  if (file && (file.size === 0 || file.size > INLINE_SOURCE_BYTES)) {
    return fail('Use the chunked upload for files above 6 MB. Empty files are unsupported.', 413);
  }
  const requestedTitle = form.get('title');
  const title = sourceTitleSchema.safeParse(
    typeof requestedTitle === 'string' ? requestedTitle.trim() || file?.name : file?.name,
  );
  const note = noteText.safeParse(form.get('text'));
  const replacement = z.uuid().nullable().safeParse(form.get('replacesId'));
  if (!title.success || !replacement.success || (!file && !note.success)
    || (file && form.has('text'))) {
    return fail('Enter a title and either a supported file or up to 30,000 characters.', 400);
  }

  let extracted;
  try {
    extracted = file ? await extractFile(file) : extractNote(note.data ?? '');
  } catch {
    return fail('Could not read this file. Try a supported file or a shorter excerpt.', 422);
  }
  const extractedLength = extracted.sections.reduce(
    (total, section) => total + (section.body?.length ?? 0), 0,
  );
  if (extractedLength > 500_000) return fail('Choose a shorter excerpt.', 422);
  const sourceId = randomUUID();
  const storagePath = file ? `${auth.user.id}/${sourceId}` : null;
  const bucket = supabase.storage.from(STUDY_MATERIALS_BUCKET);
  if (file && storagePath) {
    const { error } = await bucket.upload(storagePath, file, {
      contentType: extracted.mimeType,
    });
    if (error) return fail('Could not store the original file. Try again.', 503);
  }

  const { error } = await supabase.rpc('save_study_source', {
    source_id: sourceId,
    set_id: setId,
    source_title: title.data,
    source_kind: extracted.kind,
    source_path: storagePath,
    sections: extracted.sections,
    replaces_id: replacement.data,
  });
  if (error) {
    const { data: persisted, error: lookupError } = await supabase.from('study_sources')
      .select('id').eq('id', sourceId).maybeSingle();
    if (persisted) return reply({ id: sourceId }, 201);
    if (!lookupError && storagePath) await bucket.remove([storagePath]);
    if (error.code === 'P0002') return fail('Source to replace was not found.', 404);
    return fail('Could not save the source. Try again.', 503);
  }
  return reply({ id: sourceId }, 201);
}

export async function PATCH(request: Request, context: RouteContext<'/api/study-sets/[setId]'>) {
  if (!isSameOrigin(request)) return fail('Request origin is not allowed.', 403);
  const supabase = await createSupabase();
  const user = supabase && (await supabase.auth.getUser()).data.user;
  if (!supabase || !user) return fail('Sign in first.', 401);
  const { setId } = await context.params;
  if (!z.uuid().safeParse(setId).success) return fail('Study set not found.', 404);
  const input = sourceUpdate.safeParse(await readJson(request));
  if (!input.success) return fail('Choose a source and enter a valid title or selection.', 400);

  const update = input.data;
  const { data, error } = await supabase.from('study_sources')
    .update('title' in update ? { title: update.title } : { is_selected: update.is_selected })
    .eq('study_set_id', setId).eq('owner_id', user.id).eq('id', update.id)
    .select('title' in update ? 'id,title' : 'id,is_selected').maybeSingle();
  if (error) return fail('title' in update ? 'Could not save the title. Try again.'
    : 'Could not save the selection.', 503);
  return data ? reply(data) : fail('Source not found.', 404);
}
