import { createSupabase } from '@/lib/server/supabase';

export async function GET(request: Request) {
  const code = new URL(request.url).searchParams.get('code');
  let destination = '/study?auth=google_failed';
  if (code && code.length <= 1024) {
    try {
      const supabase = await createSupabase();
      const result = await supabase?.auth.exchangeCodeForSession(code);
      if (result?.data.user && !result.error) destination = '/study';
    } catch {
      // The study page shows a generic sign-in error.
    }
  }
  return new Response(null, {
    status: 303,
    headers: { Location: destination, 'Cache-Control': 'private, no-store' },
  });
}
