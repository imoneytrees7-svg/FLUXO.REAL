import { NextResponse, type NextRequest } from 'next/server';
import { createServerClient } from '@supabase/ssr';
import type { SupabaseClient } from '@supabase/supabase-js';
import { resolvePostLoginPathByRole } from '@/lib/post-login-routing';

// Google OAuth lands here with ?code=... — exchange it for a session, resolve
// the user's role server-side and redirect straight to their area (no hop
// through /login). This route must NEVER throw: any failure degrades to a
// soft redirect to /login?error=oauth&reason=... instead of an HTTP 500.
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const code = searchParams.get('code');

  const fail = (reason: string, code?: string, detail?: string) => {
    console.error('[oauth-callback]', reason);
    const url = new URL('/login', request.url);
    url.searchParams.set('error', 'oauth');
    if (code) url.searchParams.set('reason', code);
    if (detail) url.searchParams.set('detail', detail);
    return NextResponse.redirect(url);
  };

  try {
    if (!code) return fail('Sem ?code= na URL do Google.', 'no_code');

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
    const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '';
    if (!supabaseUrl || !supabaseAnonKey) {
      return fail('Variáveis NEXT_PUBLIC_SUPABASE_* ausentes neste ambiente.', 'env_missing');
    }

    let response = NextResponse.next({ request });
    const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options),
          );
        },
      },
    });

    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) {
      // Prefetch or a double redirect can hit this route twice: the second
      // request arrives with an already-consumed code. If the cookies from the
      // first exchange already hold a valid session, just route the user —
      // no error screen.
      const codeConsumed = /already|used|expired|invalid[^ ]* code/i.test(error.message);
      const { data: existing } = codeConsumed
        ? await supabase.auth.getUser()
        : { data: { user: null } };
      if (existing.user) {
        console.log('[oauth-callback] Código já consumido, mas sessão válida presente — roteando usuário:', existing.user.id);
        const path = await resolveRolePath(supabase, existing.user.id);
        const base = productionBase(request);
        const redirect = NextResponse.redirect(`${base}${path}`);
        response.cookies.getAll().forEach((c) => redirect.cookies.set(c));
        return redirect;
      }
      return fail(
        `exchange_failed: ${error.message} (code=${(error as { code?: string }).code ?? 'n/a'})`,
        'exchange_failed',
        `${error.message}${(error as { code?: string }).code ? ` [${(error as { code?: string }).code}]` : ''}`,
      );
    }

    const { data, error: userError } = await supabase.auth.getUser();
    if (userError || !data.user) {
      return fail('Sessão estabelecida, mas usuário indisponível.', 'no_user');
    }
    console.log('[oauth-callback] Sessão estabelecida para:', data.user.id);

    const path = await resolveRolePath(supabase, data.user.id);
    const base = productionBase(request);

    // The redirect must carry the SAME cookies the exchange wrote — building a
    // fresh response without them loses the session (the exact bug this guard
    // prevents: "sessão pode ter expirado" right after a successful login).
    const redirect = NextResponse.redirect(`${base}${path}`);
    response.cookies.getAll().forEach((c) => redirect.cookies.set(c));
    return redirect;
  } catch (err) {
    return fail(`Exceção inesperada no callback: ${String(err)}`, 'unexpected');
  }
}

// Reads the profile row with the same client that just exchanged the code (it
// holds the session in memory), and maps role/status/shop to the destination
// the login form would choose.
async function resolveRolePath(
  supabase: SupabaseClient,
  userId: string,
): Promise<string> {
  const { data, error } = await supabase
    .from('profiles')
    .select('role, status, barbershop_id')
    .eq('id', userId)
    .maybeSingle();
  if (error) {
    console.error('[oauth-callback] Falha ao ler o perfil:', error.message);
    return '/login';
  }
  if (!data) {
    console.warn('[oauth-callback] Perfil não encontrado para', userId, '— caindo para /criar-barbearia.');
    return '/criar-barbearia';
  }
  return resolvePostLoginPathByRole(
    (data.role as 'owner' | 'staff' | 'client') ?? 'client',
    (data.status as 'pending' | 'active' | 'disabled') ?? undefined,
    (data.barbershop_id as string | null) ?? undefined,
  );
}

// Behind Vercel's proxy the request origin can be internal; the forwarded host
// is what the user's browser actually sees.
function productionBase(request: NextRequest): string {
  if (process.env.NODE_ENV === 'development') return new URL(request.url).origin;
  const forwardedHost = request.headers.get('x-forwarded-host');
  if (forwardedHost) return `https://${forwardedHost}`;
  return new URL(request.url).origin;
}
