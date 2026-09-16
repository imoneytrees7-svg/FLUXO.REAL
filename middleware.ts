import { NextResponse, type NextRequest } from 'next/server';
import { createServerClient } from '@supabase/ssr';
import type { SupabaseClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '';

function createMiddlewareClient(request: NextRequest, response: NextResponse): SupabaseClient | null {
  if (!supabaseUrl || !supabaseAnonKey) return null;
  try {
    return createServerClient(supabaseUrl, supabaseAnonKey, {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options),
          );
        },
      },
    });
  } catch {
    return null;
  }
}

// Refreshes the Supabase auth cookies on every request so server components
// and the browser agree on the session. Never throws: any failure degrades to
// letting the request through untouched (the client-side gates handle auth UX).
export async function middleware(request: NextRequest) {
  const response = NextResponse.next({ request });

  try {
    const supabase = createMiddlewareClient(request, response);
    if (!supabase) return response;

    // Only refresh the session when the auth cookies are present — this avoids
    // an outbound network call (and its failure modes) on every public page.
    const hasAuthCookies = request.cookies.getAll().some((c) =>
      c.name.startsWith('sb-') && (c.name.endsWith('-auth-token') || c.name.endsWith('-auth-token.0')),
    );
    if (hasAuthCookies) {
      const { error } = await supabase.auth.getUser();
      if (error) {
        console.warn('[middleware] Sessão inválida ou expirada:', error.message);
      }
    }
  } catch (err) {
    console.error('[middleware] Falha inesperada — seguindo sem verificação:', err);
  }

  return response;
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
};
