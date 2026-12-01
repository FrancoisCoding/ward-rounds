import { z } from 'zod';
import { setDetailsSchema } from '@/lib/study-contract';

export const sessionSchema = z.object({
  email: z.string().nullable(),
  isConfigured: z.boolean(),
});

export type ISetDetails = z.infer<typeof setDetailsSchema>;

export const field = 'grid gap-1.5 text-sm font-semibold';
export const sessionKey = ['pilot-session'];

export function ErrorMessage({ error }: { error: Error | null }) {
  return error && <p className="text-sm font-semibold text-destructive" role="alert">
    {error.message}
  </p>;
}
