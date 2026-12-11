import { z } from 'zod';

type TJson = string | number | boolean | null | TJson[] | { [key: string]: TJson };

type TResponseMetadata = Pick<Headers, 'get' | 'has'>;

const errorSchema = z.object({ error: z.string().min(1) });

/** Read the API error envelope and fall back to a message for the current action. */
export async function responseErrorMessage(
  response: Response,
  fallback = 'The request could not be completed.',
) {
  const error = errorSchema.safeParse(await response.json().catch(() => null));
  return error.success ? error.data.error : fallback;
}

/** Observe successful response metadata, then validate JSON before returning query or mutation data. */
export async function send<T>(
  url: string,
  schema: z.ZodType<T>,
  init?: RequestInit,
  onHeaders?: (headers: TResponseMetadata) => void,
): Promise<T> {
  const response = await fetch(url, init);
  if (!response.ok) throw new Error(await responseErrorMessage(response));
  onHeaders?.(response.headers);
  const parsed = schema.safeParse(await response.json().catch(() => null));
  if (!parsed.success)
    throw new Error('The server returned an invalid response. Please try again.');
  return parsed.data;
}

/** Encode a JSON request for an API mutation. */
export function json(method: 'POST' | 'PATCH', data: TJson): RequestInit {
  return {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  };
}

export const idResponse = z.object({ id: z.string() });
