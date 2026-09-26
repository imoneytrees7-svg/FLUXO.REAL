import { createClient } from '@supabase/supabase-js';
import { createSupabaseServerClient } from './supabase-server';

export const billingEnabled = () => process.env.BILLING_ENABLED === 'true';

export function billingDatabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error('Banco de cobrança não configurado.');
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

export async function authenticatedOwner() {
  const supabase = createSupabaseServerClient();
  const { data: auth, error } = await supabase.auth.getUser();
  if (error || !auth.user) return null;
  const { data: profile } = await supabase.from('profiles')
    .select('id, email, role, status, barbershop_id')
    .eq('id', auth.user.id).maybeSingle();
  if (!profile || profile.role !== 'owner' || profile.status !== 'active' || !profile.barbershop_id) return null;
  const { data: shop, error: shopError } = await supabase.from('barbershops')
    .select('billing_root_id').eq('id', profile.barbershop_id).maybeSingle();
  // The first deployment can precede the billing migration.
  if (shopError && billingEnabled()) return null;
  return {
    id: profile.id as string, email: profile.email as string,
    shopId: profile.barbershop_id as string,
    rootId: (shop?.billing_root_id || profile.barbershop_id) as string,
  };
}
