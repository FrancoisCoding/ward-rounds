import { z } from 'zod';
import { fail } from '@/lib/server/http';
import { extractSlideDiagram } from '@/lib/server/slide-diagram';
import { createSupabase } from '@/lib/server/supabase';
import { MAX_SOURCE_BYTES, STUDY_MATERIALS_BUCKET } from '@/lib/study-contract';

export async function GET(request: Request,
  context: RouteContext<'/api/study-sources/[sourceId]/diagram'>) {
  const { sourceId } = await context.params;
  const query = new URL(request.url).searchParams;
  const position = z.coerce.number().int().min(1).max(250).safeParse(query.get('position'));
  const index = z.coerce.number().int().min(0).max(7).safeParse(query.get('index') ?? '0');
  if (!position.success || !index.success || !z.uuid().safeParse(sourceId).success) {
    return fail('Diagram not found.', 404);
  }
  const supabase = await createSupabase();
  if (!supabase || !(await supabase.auth.getUser()).data.user) return fail('Sign in first.', 401);
  const { data: file } = await supabase.from('study_sources').select('object_path')
    .eq('id', sourceId).eq('kind', 'pptx').maybeSingle();
  if (!file?.object_path) return fail('Diagram not found.', 404);
  const { data } = await supabase.storage.from(STUDY_MATERIALS_BUCKET).download(file.object_path,
    {}, { signal: AbortSignal.timeout(25_000) });
  if (!data || data.size > MAX_SOURCE_BYTES) return fail('Could not open the source file.', 503);
  try {
    const image = extractSlideDiagram(new Uint8Array(await data.arrayBuffer()), position.data,
      index.data);
    if (!image) return fail('No supported image on this slide.', 404);
    return new Response(Uint8Array.from(image.bytes), { headers: {
      'Content-Type': image.mime,
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
      'X-Diagram-Count': String(image.count),
    } });
  } catch {
    return fail('Could not read diagrams from this file.', 422);
  }
}
