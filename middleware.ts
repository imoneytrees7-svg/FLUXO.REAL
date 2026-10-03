import { NextResponse, type NextRequest } from 'next/server';
import { createServerClient } from '@supabase/ssr';
import type { SupabaseClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '';

// Routes that require a signed-in backoffice user. The client-side gates keep
// working as the second layer (they also enforce role/status specifics).
// NOTE: /agendar (customer booking) is intentionally PUBLIC — clients access
// it via shared links without any login.
const PROTECTED_PREFIXES = [
  '/admin',
  '/agenda',
  '/clientes',
  '/profissionais',
  '/servicos',
  '/financeiro',
  '/links',
  '/marketing',
  '/plano',
  '/configuracoes',
  '/minha-agenda',
  '/fila-de-espera',
  '/criar-barbearia',
  '/aguardando-aprovacao',
];

function isProtected(pathname: string): boolean {
  // /agendar is the public customer booking route — never protect it,
  // even though it shares a prefix stem with /agenda.
  if (pathname === '/agendar' || pathname.startsWith('/agendar/')) return false;
  return PROTECTED_PREFIXES.some(
    (p) => pathname === p || pathname.startsWith(`${p}/`),
  );
}

function createMiddlewareClient(
  request: NextRequest,
  setResponse: (cookies: { name: string; value: string; options?: any }[]) => void,
): SupabaseClient | null {
  if (!supabaseUrl || !supabaseAnonKey) return null;
  try {
    return createServerClient(supabaseUrl, supabaseAnonKey, {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          setResponse(cookiesToSet);
        },
      },
    });
  } catch {
    return null;
  }
}

// Refreshes the Supabase auth cookies on every request and bounces signed-out
// users away from protected routes — server-side, before any page renders.
// Public pages remain available during auth outages. Protected pages fail
// closed with 503 when the session cannot be verified.
export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  let response = NextResponse.next({ request });

  const unavailable = () => {
    const blocked = NextResponse.json({ error: 'Autenticação temporariamente indisponível.' }, { status: 503 });
    blocked.headers.set('Cache-Control', 'private, no-store');
    return blocked;
  };

  try {
    const supabase = createMiddlewareClient(request, (cookiesToSet) => {
      const previousCookies = response.cookies.getAll();
      response = NextResponse.next({ request });
      previousCookies.forEach((cookie) => response.cookies.set(cookie));
      cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      response.headers.set('Cache-Control', 'private, no-store');
    });
    if (!supabase) return isProtected(pathname) ? unavailable() : response;

    const hasAuthCookies = request.cookies.getAll().some((c) =>
      c.name.startsWith('sb-') && (c.name.endsWith('-auth-token') || c.name.endsWith('-auth-token.0')),
    );

    let user = null;
    if (hasAuthCookies) {
      const { data, error } = await supabase.auth.getUser();
      if (error) {
        console.warn('[middleware] Sessão inválida ou expirada:', error.message);
      }
      user = data?.user ?? null;
    }

    if (isProtected(pathname) && !user) {
      const loginUrl = new URL('/login', request.url);
      loginUrl.searchParams.set('redirect', pathname);
      const redirect = NextResponse.redirect(loginUrl);
      response.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
      redirect.headers.set('Cache-Control', 'private, no-store');
      return redirect;
    }
  } catch (err) {
    console.error('[middleware] Falha inesperada ao verificar sessão:', err);
    if (isProtected(pathname)) return unavailable();
  }

  return response;
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
};
