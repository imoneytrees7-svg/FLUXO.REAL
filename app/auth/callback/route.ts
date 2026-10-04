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
  const signupIntent = request.cookies.get('fluxo-real-oauth-signup')?.value ?? null;
  const isPasswordRecovery = request.cookies.get('fluxo-real-password-recovery')?.value === '1';

  const clearSignupIntent = (response: NextResponse) => {
    response.cookies.set('fluxo-real-oauth-signup', '', {
      path: '/auth/callback',
      maxAge: 0,
    });
    response.cookies.set('fluxo-real-password-recovery', '', {
      path: '/auth/callback',
      maxAge: 0,
    });
    return response;
  };

  const fail = (reason: string, code?: string, detail?: string) => {
    console.error('[oauth-callback]', reason);
    const url = new URL('/login', request.url);
    url.searchParams.set('error', 'oauth');
    if (code) url.searchParams.set('reason', code);
    if (detail) url.searchParams.set('detail', detail);
    return clearSignupIntent(NextResponse.redirect(url));
  };

  try {
    if (!code) return fail('Sem ?code= na URL do Google.', 'no_code');

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
    const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '';
    const envProblem = diagnoseEnv(supabaseUrl, supabaseAnonKey);
    if (envProblem) {
      return fail(envProblem, 'env_missing');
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
        const path = isPasswordRecovery
          ? '/redefinir-senha'
          : await resolveRolePath(supabase, existing.user.id, signupIntent);
        const base = productionBase(request);
        const redirect = NextResponse.redirect(`${base}${path}`);
        response.cookies.getAll().forEach((c) => redirect.cookies.set(c));
        return clearSignupIntent(redirect);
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

    const path = isPasswordRecovery
      ? '/redefinir-senha'
      : await resolveRolePath(supabase, data.user.id, signupIntent);
    const base = productionBase(request);

    // The redirect must carry the SAME cookies the exchange wrote — building a
    // fresh response without them loses the session (the exact bug this guard
    // prevents: "sessão pode ter expirado" right after a successful login).
    const redirect = NextResponse.redirect(`${base}${path}`);
    response.cookies.getAll().forEach((c) => redirect.cookies.set(c));
    return clearSignupIntent(redirect);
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
  signupIntent: string | null,
): Promise<string> {
  const { data: platformAdmin, error: platformAdminError } = await supabase
    .from('platform_admins')
    .select('user_id')
    .eq('user_id', userId)
    .maybeSingle();
  if (!platformAdminError && platformAdmin) return '/admin/sistema';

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
    // Never infer a new owner from a missing profile. A missing row must not send an existing Google login into onboarding.
    console.warn('[oauth-callback] Perfil não encontrado para', userId, '— encaminhando para login com erro.');
    return '/login?error=profile_missing';
  }
  // Supabase's OAuth provider does not receive the signup form's selected role.
  // A new Google user therefore starts as a client. An explicit owner signup
  // must reach onboarding, where creating the shop persists the owner role.
  if (signupIntent === 'owner' && data.role === 'client' && !data.barbershop_id) {
    return '/criar-barbearia?signup=owner';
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

// "Invalid API key" almost always means URL and anon key came from different
// Supabase projects (or the key was rotated). The anon key is a JWT whose
// "ref" claim must match the subdomain of the URL — verify that mismatch here.
function diagnoseEnv(url: string, anonKey: string): string | null {
  if (!url || !anonKey) {
    return 'Variáveis NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY ausentes na Vercel. Preencha as duas para o ambiente Production e faça o redeploy.';
  }
  const urlMatch = url.match(/^https:\/\/([a-z0-9]{20})\.supabase\.co\/?$/i);
  if (!urlMatch) {
    return `NEXT_PUBLIC_SUPABASE_URL mal formatada (${url.slice(0, 40)}...). Use https://<ref>.supabase.co sem barra final nem sufixo.`;
  }
  if (!anonKey.startsWith('eyJ')) {
    return 'NEXT_PUBLIC_SUPABASE_ANON_KEY não parece uma chave JWT (deve começar com "eyJ..."). Copie novamente em Supabase → Settings → API → anon public.';
  }
  const urlRef = urlMatch[1];
  try {
    const payload = JSON.parse(Buffer.from(anonKey.split('.')[1], 'base64url').toString());
    const keyRef = payload?.ref;
    if (keyRef && keyRef !== urlRef) {
      return `URL e anon key são de PROJETOS DIFERENTES: URL aponta para "${urlRef}" mas a chave pertence ao projeto "${keyRef}". A Vercel precisa das duas do MESMO projeto (${urlRef}) — corrija e faça o redeploy.`;
    }
    const exp = payload?.exp;
    if (typeof exp === 'number' && exp * 1000 < Date.now()) {
      return `A anon key está EXPIRADA (projeto "${keyRef ?? urlRef}"). Gere uma nova em Supabase → Settings → API e atualize na Vercel.`;
    }
  } catch {
    return 'NEXT_PUBLIC_SUPABASE_ANON_KEY não pôde ser decodificada como JWT. Copie novamente em Supabase → Settings → API → anon public.';
  }
  return null;
}
