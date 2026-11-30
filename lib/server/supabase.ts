import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';

export async function createSupabase() {
  const url = process.env.SUPABASE_PROJECT_URL;
  const key = process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return null;
  const cookieStore = await cookies();

  return createServerClient(url, key, {
    cookieOptions: {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
    },
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (entries) => {
        for (const { name, value, options } of entries) {
          cookieStore.set(name, value, options);
        }
      },
    },
  });
}
