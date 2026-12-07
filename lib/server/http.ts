import { z } from 'zod';

/** Return private JSON while allowing safe presentation headers without weakening cache controls. */
export function reply(value: object | null, status = 200, headers?: HeadersInit) {
  const responseHeaders = new Headers(headers);
  responseHeaders.set('Cache-Control', 'private, no-store');
  return Response.json(value, { status, headers: responseHeaders });
}

export function fail(message: string, status: number) {
  return reply({ error: message }, status);
}

export function isSameOrigin(request: Request) {
  const origin = request.headers.get('origin');
  if (request.headers.get('sec-fetch-site') === 'cross-site') return false;
  if (origin === null) return true;
  try {
    const requestUrl = new URL(request.url);
    const requestHost = request.headers.get('host') ?? requestUrl.host;
    const originUrl = new URL(origin);
    return originUrl.host === requestHost && originUrl.protocol === requestUrl.protocol;
  } catch {
    return false;
  }
}

export async function readBody(request: Request, limit: number) {
  if (Number(request.headers.get('content-length')) > limit || !request.body) return null;
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > limit) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  return new Response(Buffer.concat(chunks, size), {
    headers: { 'Content-Type': request.headers.get('content-type') ?? '' },
  });
}

export async function readJson(request: Request, limit = 4096) {
  if (!request.headers.get('content-type')?.startsWith('application/json')) return null;
  const body = await readBody(request, limit);
  const parsed = z.json().safeParse(await body?.json().catch(() => null));
  return parsed.success ? parsed.data : null;
}
