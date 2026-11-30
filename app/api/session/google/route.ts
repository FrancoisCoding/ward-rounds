import { fail, isSameOrigin, reply } from '@/lib/server/http';
import { createSupabase } from '@/lib/server/supabase';

const unavailable = () => fail('Google sign-in is unavailable. Try again.', 503);

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return fail('Request origin is not allowed.', 403);
  const supabase = await createSupabase();
  const providerUrl = process.env.SUPABASE_PROJECT_URL;
  if (!supabase || !providerUrl) return unavailable();

  try {
    const requestUrl = new URL(request.url);
    const host = request.headers.get('host') ?? requestUrl.host;
    const origin = new URL(process.env.WARD_ROUNDS_SITE_URL || `${requestUrl.protocol}//${host}`);
    if (!['http:', 'https:'].includes(origin.protocol) || origin.username || origin.password) {
      return unavailable();
    }
    const callback = new URL('/auth/callback', origin).toString();
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: callback, skipBrowserRedirect: true },
    });
    if (error || !data.url) return unavailable();
    const destination = new URL(data.url);
    if (destination.origin !== new URL(providerUrl).origin
      || destination.pathname !== '/auth/v1/authorize') {
      return unavailable();
    }
    return reply({ url: destination.toString() });
  } catch {
    return unavailable();
  }
}
