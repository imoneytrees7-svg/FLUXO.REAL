import { createBrowserClient } from '@supabase/ssr';
import type { SupabaseClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '';

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

// Cookie-based browser client (same storage as the middleware and the OAuth
// callback), so the session survives reloads and is visible to the server.
export const supabase: SupabaseClient = createBrowserClient(
  supabaseUrl || 'http://127.0.0.1:54321',
  supabaseAnonKey || 'public-anon-key-placeholder',
);

// A new identity must get a new JS runtime: module stores and in-flight queries
// from the previous account must never be reused by client-side navigation.
if (typeof window !== 'undefined') {
  let previousUserId: string | null | undefined;
  supabase.auth.onAuthStateChange((_event, session) => {
    const nextUserId = session?.user.id ?? null;
    const changedAccount = previousUserId != null && previousUserId !== nextUserId;
    previousUserId = nextUserId;
    if (changedAccount) {
      try { window.localStorage.removeItem('shop-settings-v1'); } catch { /* storage unavailable */ }
      window.location.replace('/login');
    }
  });
}
