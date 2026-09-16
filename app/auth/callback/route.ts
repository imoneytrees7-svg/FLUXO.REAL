import { NextResponse, type NextRequest } from 'next/server';
import { createServerClient } from '@supabase/ssr';

// Google OAuth lands here with ?code=... — exchange it for a session and
// persist the auth cookies before redirecting the user to their area.
export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get('code');
  const next = searchParams.get('next') ?? '/login';

  let response = NextResponse.redirect(
    `${origin}${code ? '/login' : '/login?error=oauth'}`,
  );

  if (code) {
    const supabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL ?? '',
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '',
      {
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
      },
    );

    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      response = NextResponse.redirect(`${origin}${next}`);
      const { data } = await supabase.auth.getUser();
      console.log('[oauth-callback] Sessão trocada com sucesso para:', data.user?.id ?? 'desconhecido');
    } else {
      console.error('[oauth-callback] Falha ao trocar o código por sessão:', error.message);
      response = NextResponse.redirect(`${origin}/login?error=oauth`);
    }
  }

  return response;
}
