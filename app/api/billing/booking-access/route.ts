import { NextRequest, NextResponse } from 'next/server';
import { billingDatabase, billingEnabled } from '@/lib/billing-server';
import { isPaidStatus } from '@/lib/billing-plans';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const shopId = request.nextUrl.searchParams.get('shopId');
  if (!shopId || !/^[0-9a-f]{8}-[0-9a-f-]{27,}$/i.test(shopId))
    return NextResponse.json({ error: 'Barbearia inválida.' }, { status: 400 });
  if (!billingEnabled()) return NextResponse.json({ bookable: true, vip: true });
  try {
    const db = billingDatabase();
    const { data: shop, error } = await db.from('barbershops')
      .select('id, billing_required, billing_root_id').eq('id', shopId).maybeSingle();
    if (error || !shop) throw error || new Error('Barbearia não encontrada.');
    if (!shop.billing_required) return NextResponse.json({ bookable: true, vip: true });
    const { data: account, error: accountError } = await db.from('billing_accounts')
      .select('plan_id, status, current_period_end')
      .eq('barbershop_id', shop.billing_root_id || shop.id).maybeSingle();
    if (accountError) throw accountError;
    const active = isPaidStatus(account?.status ?? null, account?.current_period_end ?? null);
    const unitAllowed = !shop.billing_root_id || account?.plan_id === 'empire';
    return NextResponse.json({
      bookable: active && unitAllowed,
      vip: active && unitAllowed && (account?.plan_id === 'pro' || account?.plan_id === 'empire'),
    }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('[billing] booking access:', error);
    return NextResponse.json({ error: 'Agendamento temporariamente indisponível.' }, { status: 503 });
  }
}
