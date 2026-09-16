import { NextResponse, type NextRequest } from 'next/server';
import { createServerClient } from '@supabase/ssr';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createSupabaseServerClient } from '@/lib/supabase-server';
import { resolvePostLoginPathByRole } from '@/lib/post-login-routing';

// Google OAuth lands here with ?code=... — exchange it for a session, resolve
// the user's role server-side and redirect straight to their area (no hop
// through /login). This route must NEVER throw: any failure degrades to a
// soft redirect to /login?error=oauth instead of an HTTP 500.
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const code = searchParams.get('code');
  const next = searchParams.get('next');

  const fail = (reason: string) => {
    console.error('[oauth-callback]', reason);
    const url = new URL('/login', request.url);
    url.searchParams.set('error', 'oauth');
    return NextResponse.redirect(url);
  };

  let supabase: SupabaseClient | null = null;
  let response = NextResponse.next({ request });

  try {
    if (!code) return fail('Sem ?code= na URL do Google — redirecionando ao login.');

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
    const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '';
    if (!supabaseUrl || !supabaseAnonKey) {
      return fail('Variáveis NEXT_PUBLIC_SUPABASE_* ausentes neste ambiente.');
    }

    supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options),
          );
        },
      },
    });

    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) return fail(`Falha ao trocar o código por sessão: ${error.message}`);

    const { data, error: userError } = await supabase.auth.getUser();
    if (userError || !data.user) return fail('Sessão estabelecida, mas usuário indisponível.');
    console.log('[oauth-callback] Sessão estabelecida para:', data.user.id);

    const path = await resolveRolePath(data.user.id);
    const base = productionBase(request);
    return NextResponse.redirect(`${base}${path}`);
  } catch (err) {
    return fail(`Exceção inesperada no callback: ${String(err)}`);
  }
}

// Reads the profile row server-side (cookies already set by the exchange) and
// maps role/status/shop to the same destination the login form would choose.
async function resolveRolePath(userId: string): Promise<string> {
  try {
    const supabase = createSupabaseServerClient();
    const { data } = await supabase
      .from('profiles')
      .select('role, status, barbershop_id')
      .eq('id', userId)
      .maybeSingle();
    if (!data) {
      console.warn('[oauth-callback] Perfil não encontrado para', userId, '— caindo para /criar-barbearia.');
      return '/criar-barbearia';
    }
    return resolvePostLoginPathByRole(
      (data.role as 'owner' | 'staff' | 'client') ?? 'client',
      (data.status as 'pending' | 'active' | 'disabled') ?? undefined,
      (data.barbershop_id as string | null) ?? undefined,
    );
  } catch (err) {
    console.error('[oauth-callback] Falha ao ler o perfil — caindo para /login:', err);
    return '/login';
  }
}

// Behind Vercel's proxy the request origin can be internal; the forwarded host
// is what the user's browser actually sees.
function productionBase(request: NextRequest): string {
  if (process.env.NODE_ENV === 'development') return new URL(request.url).origin;
  const forwardedHost = request.headers.get('x-forwarded-host');
  if (forwardedHost) return `https://${forwardedHost}`;
  return new URL(request.url).origin;
}
