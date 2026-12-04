import { z } from 'zod';
import type { User } from '@supabase/supabase-js';
import type { IAccountSession } from '../account-profile';

function googleAvatar(value?: string) {
  if (typeof value !== 'string' || value.length > 2000) return null;
  try {
    const image = new URL(value);
    if (image.protocol !== 'https:' || image.username || image.password || image.port
      || !image.hostname.endsWith('.googleusercontent.com')) return null;
    return image.toString();
  } catch {
    return null;
  }
}

export function accountSession(user: User | null, isConfigured: boolean): IAccountSession {
  const fields = z.object({
    full_name: z.string().optional().catch(undefined),
    name: z.string().optional().catch(undefined),
    avatar_url: z.string().optional().catch(undefined),
    picture: z.string().optional().catch(undefined),
  });
  const metadata = fields.safeParse(user?.user_metadata).data;
  const name = [metadata?.full_name, metadata?.name].find(value =>
    typeof value === 'string' && value.trim(),
  );
  return {
    email: user?.email ?? null,
    isConfigured,
    displayName: typeof name === 'string' ? name.trim().slice(0, 120) : null,
    avatarUrl: googleAvatar(metadata?.avatar_url) ?? googleAvatar(metadata?.picture),
  };
}
