import type { IStudySet, IStudySource } from '@/lib/study-contract';

export interface ISession {
  email: string | null;
  isConfigured: boolean;
}

export interface ISetDetails extends IStudySet {
  study_sources: IStudySource[];
}

export const field = 'grid gap-1.5 text-sm font-semibold';
export const sessionKey = ['pilot-session'];

export function ErrorMessage({ error }: { error: Error | null }) {
  return error && <p className="text-sm font-semibold text-destructive" role="alert">
    {error.message}
  </p>;
}
