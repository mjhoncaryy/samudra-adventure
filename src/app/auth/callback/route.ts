import { NextResponse, type NextRequest } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { isSafeNextPath } from '@/lib/validation/schemas';

/**
 * Supabase Auth PKCE callback route for email confirmation and password recovery (FR-AUTH-05, FR-AUTH-06).
 */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get('code');
  const rawNext = searchParams.get('next');
  const nextPath = isSafeNextPath(rawNext) ? rawNext : '/shop';

  if (code) {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);

    if (!error) {
      const forwardedHost = request.headers.get('x-forwarded-host');
      const isLocal = process.env.NODE_ENV === 'development';
      const baseOrigin =
        !isLocal && forwardedHost ? `https://${forwardedHost}` : origin;

      return NextResponse.redirect(`${baseOrigin}${nextPath}`);
    }
  }

  return NextResponse.redirect(`${origin}/login?error=auth_callback_failed`);
}
