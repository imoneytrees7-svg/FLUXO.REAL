import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '';

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

function createSupabaseClient(): SupabaseClient {
  // The real host ALWAYS comes from NEXT_PUBLIC_SUPABASE_URL — never a
  // hardcoded URL. The neutral fallback below only exists so builds and
  // static prerenders without env vars can import this module without
  // crashing; its calls fail gracefully downstream.
  return createClient(
    supabaseUrl || 'http://127.0.0.1:54321',
    supabaseAnonKey || 'public-anon-key-placeholder',
    isSupabaseConfigured
      ? undefined
      : { auth: { persistSession: false, autoRefreshToken: false } },
  );
}

export const supabase: SupabaseClient = createSupabaseClient();
