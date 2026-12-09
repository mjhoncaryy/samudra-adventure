import { NextResponse, type NextRequest } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { isSafeNextPath } from '@/lib/validation/schemas';

/**
 * Supabase Auth PKCE callback route for email confirmation and password recovery (FR-AUTH-05, FR-AUTH-06).
 */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get('code');
  const rawType = searchParams.get('type');
  const rawNext = searchParams.get('next');
  const nextPath = isSafeNextPath(rawNext) ? rawNext : '/shop';

  const forwardedHost = request.headers.get('x-forwarded-host');
  const proto =
    request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim() ||
    request.nextUrl.protocol.replace(/:$/, '') ||
    'http';
  const baseOrigin = forwardedHost ? `${proto}://${forwardedHost}` : origin;

  if (code) {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);

    if (!error) {
      if (rawType === 'recovery') {
        return NextResponse.redirect(`${baseOrigin}/profile?recovery=1`);
      }
      const nextQuery =
        nextPath !== '/' && nextPath !== '/shop'
          ? `?next=${encodeURIComponent(nextPath)}`
          : '';
      return NextResponse.redirect(`${baseOrigin}/auth/verified${nextQuery}`);
    }
  }

  return NextResponse.redirect(`${baseOrigin}/login?error=auth_callback_failed`);
}
