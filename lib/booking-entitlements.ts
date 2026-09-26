import 'server-only';
import { calendarDatabase } from '@/lib/calendar-server';

function isPaidStatus(status: string | null, expires: string | null) {
  return (status === 'active' || status === 'trialing') &&
    Boolean(expires && new Date(expires).getTime() > Date.now());
}

export async function shopEntitlements(shopId: string) {
  if (process.env.BILLING_ENABLED !== 'true') return { bookable: true, vip: true, calendar: true };
  const db = calendarDatabase();
  const { data: shop, error } = await db.from('barbershops')
    .select('id, billing_required, billing_root_id').eq('id', shopId).maybeSingle();
  if (error || !shop) throw error || new Error('Barbearia não encontrada.');
  if (!shop.billing_required) return { bookable: true, vip: true, calendar: true };
  const { data: account, error: accountError } = await db.from('billing_accounts')
    .select('plan_id, status, current_period_end')
    .eq('barbershop_id', shop.billing_root_id || shop.id).maybeSingle();
  if (accountError) throw accountError;
  const active = isPaidStatus(account?.status ?? null, account?.current_period_end ?? null);
  const unitAllowed = !shop.billing_root_id || account?.plan_id === 'empire';
  const bookable = active && unitAllowed;
  const vip = bookable && (account?.plan_id === 'pro' || account?.plan_id === 'empire');
  return { bookable, vip, calendar: vip };
}
