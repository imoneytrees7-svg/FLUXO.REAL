import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '';

function createPlaceholder(): SupabaseClient {
  // Build-time/CI fallback: keeps module import safe when env vars are absent
  // so static prerender never crashes. All calls fail gracefully downstream.
  return createClient('https://placeholder.supabase.co', 'public-anon-key-placeholder', {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export const supabase: SupabaseClient = supabaseUrl && supabaseAnonKey
  ? createClient(supabaseUrl, supabaseAnonKey)
  : createPlaceholder();

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);
