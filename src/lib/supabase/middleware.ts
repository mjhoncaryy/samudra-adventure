import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import type { Database } from '@/types/database';
import { getSupabaseEnv } from './env';

const CUSTOMER_PREFIXES = ['/cart', '/checkout', '/orders'];
const AUTHENTICATED_PREFIXES = ['/profile'];
const AUTH_PATHS = new Set(['/login', '/register']);

function matchesPrefix(pathname: string, prefixes: string[]): boolean {
  return prefixes.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

function buildRedirectResponse(
  request: NextRequest,
  pathname: string,
  search: string,
  source: NextResponse,
): NextResponse {
  const host = request.headers.get('x-forwarded-host') ?? request.headers.get('host');
  const proto =
    request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim() ||
    request.nextUrl.protocol.replace(/:$/, '') ||
    'http';

  let target: URL;
  if (host) {
    target = new URL(`${pathname}${search}`, `${proto}://${host}`);
  } else {
    target = request.nextUrl.clone();
    target.pathname = pathname;
    target.search = search;
  }

  const response = NextResponse.redirect(target);
  for (const cookie of source.cookies.getAll()) {
    response.cookies.set(cookie);
  }
  return response;
}

/**
 * Session refresh & route guard helper wired into `src/middleware.ts` (PRD Section 9.3).
 */
export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });
  const { url, publishableKey } = getSupabaseEnv();

  const supabase = createServerClient<Database>(url, publishableKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        for (const { name, value } of cookiesToSet) {
          request.cookies.set(name, value);
        }
        supabaseResponse = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) {
          supabaseResponse.cookies.set(name, value, options);
        }
      },
    },
  });

  // Always verify user server-side via Auth server (never trust getSession or user_metadata).
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { pathname, search } = request.nextUrl;
  const isAdminRoute = pathname === '/admin' || pathname.startsWith('/admin/');
  const isCustomerRoute = matchesPrefix(pathname, CUSTOMER_PREFIXES);
  const isAuthenticatedRoute = matchesPrefix(pathname, AUTHENTICATED_PREFIXES);
  const isAuthRoute = AUTH_PATHS.has(pathname);

  if (!user && (isCustomerRoute || isAuthenticatedRoute || isAdminRoute)) {
    const targetPath = isAdminRoute ? '/' : '/login';
    const targetSearch = isAdminRoute
      ? ''
      : `?next=${encodeURIComponent(`${pathname}${search}`)}`;
    return buildRedirectResponse(request, targetPath, targetSearch, supabaseResponse);
  }

  if (user && (isAdminRoute || isAuthRoute)) {
    const { data: profile } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .maybeSingle();

    const isAdmin = profile?.role === 'admin';

    if (isAdminRoute && !isAdmin) {
      return buildRedirectResponse(request, '/', '', supabaseResponse);
    }

    if (isAuthRoute) {
      return buildRedirectResponse(
        request,
        isAdmin ? '/admin/orders' : '/shop',
        '',
        supabaseResponse,
      );
    }
  }

  return supabaseResponse;
}
