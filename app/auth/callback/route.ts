import { NextResponse, type NextRequest } from 'next/server';
import { createServerClient } from '@supabase/ssr';
import type { SupabaseClient } from '@supabase/supabase-js';

// Google OAuth lands here with ?code=... — exchange it for a session and
// persist the auth cookies before redirecting the user to their area.
// This route must NEVER throw: any failure degrades to a soft redirect to
// /login with an error flag, instead of an HTTP 500.
export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get('code');
  const next = searchParams.get('next') ?? '/login';

  let supabase: SupabaseClient | null = null;
  let response = NextResponse.redirect(`${origin}/login?error=oauth`);

  try {
    if (!code) {
      console.error('[oauth-callback] Sem ?code= na URL do Google — redirecionando ao login.');
      return response;
    }

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
    const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '';
    if (!supabaseUrl || !supabaseAnonKey) {
      console.error('[oauth-callback] Variáveis NEXT_PUBLIC_SUPABASE_* ausentes neste ambiente.');
      return response;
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
    if (error) {
      console.error('[oauth-callback] Falha ao trocar o código por sessão:', error.message);
      return response;
    }

    const { data } = await supabase.auth.getUser();
    console.log('[oauth-callback] Sessão estabelecida para:', data.user?.id ?? 'desconhecido');
    response = NextResponse.redirect(`${origin}${next}`);
  } catch (err) {
    console.error('[oauth-callback] Exceção inesperada no callback:', err);
    response = NextResponse.redirect(`${origin}/login?error=oauth`);
  }

  return response;
}
