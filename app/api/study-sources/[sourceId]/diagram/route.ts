import { z } from 'zod';
import { getDatabase } from '@/lib/server/database';
import { fail } from '@/lib/server/http';
import { readSourceDiagram } from '@/lib/server/private-slide-diagrams';
import { createSupabase } from '@/lib/server/supabase';
import { MAX_SOURCE_BYTES, STUDY_MATERIALS_BUCKET } from '@/lib/study-contract';

export const maxDuration = 60;

class SourceDownloadError extends Error {}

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
  if (!supabase) return fail('Sign in first.', 401);
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return fail('Sign in first.', 401);
  const { data: file, error } = await supabase.from('study_sources').select('object_path')
    .eq('id', sourceId).eq('owner_id', user.id).eq('kind', 'pptx').maybeSingle();
  if (error) return fail('Could not open the source file. Try again.', 503);
  if (!file || typeof file.object_path !== 'string') return fail('Diagram not found.', 404);
  const path = file.object_path;

  try {
    const diagram = await readSourceDiagram(getDatabase(), { sourceId, ownerId: user.id },
      position.data, index.data, async () => {
        const { data } = await supabase.storage.from(STUDY_MATERIALS_BUCKET).download(path,
          {}, { signal: AbortSignal.timeout(25_000) });
        if (!data || data.size > MAX_SOURCE_BYTES) throw new SourceDownloadError();
        return new Uint8Array(await data.arrayBuffer());
      });
    if (diagram.status === 'busy') {
      const response = fail('Slide images are being prepared. Try again shortly.', 503);
      response.headers.set('Retry-After', '1');
      return response;
    }
    if (diagram.status !== 'found') return fail('No supported image on this slide.', 404);
    return new Response(Uint8Array.from(diagram.bytes), { headers: {
      'Content-Type': diagram.mime,
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
      'X-Diagram-Count': String(diagram.count),
    } });
  } catch (error) {
    if (error instanceof SourceDownloadError) return fail('Could not open the source file.', 503);
    return fail('Could not load diagrams. Try again or download the original file.', 503);
  }
}
