import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';

// Server client bound to Next.js cookies() so the OAuth code exchange and any
// server-side session read see the same cookie jar as the browser.
export async function createSupabaseServerClient() {
  const cookieStore = await cookies();

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL ?? '',
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '',
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options),
            );
          } catch {
            // Called from a Server Component render — safe to ignore; the
            // middleware refresh path handles cookie writes.
          }
        },
      },
    },
  );
}
