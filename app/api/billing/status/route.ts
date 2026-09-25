import { NextResponse } from 'next/server';
import { authenticatedOwner, billingDatabase, billingEnabled } from '@/lib/billing-server';
import { isPaidStatus } from '@/lib/billing-plans';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const owner = await authenticatedOwner();
  if (!owner) return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 });
  if (!billingEnabled()) {
    return NextResponse.json({ configured: false, required: false, plan: null });
  }
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) return NextResponse.json({ error: 'Cobrança indisponível.' }, { status: 503 });
  const db = billingDatabase();
  const [{ data: shop, error: shopError }, { data: account, error: accountError }] = await Promise.all([
    db.from('barbershops').select('billing_required').eq('id', owner.rootId).single(),
    db.from('billing_accounts').select('plan_id, status, current_period_end, stripe_customer_id')
      .eq('barbershop_id', owner.rootId).maybeSingle(),
  ]);
  if (shopError || accountError || !shop) return NextResponse.json({ error: 'Falha ao consultar assinatura.' }, { status: 503 });
  return NextResponse.json({
    configured: Boolean(process.env.STRIPE_SECRET_KEY && process.env.STRIPE_WEBHOOK_SECRET && process.env.STRIPE_PRICE_STARTER && process.env.STRIPE_PRICE_PRO && process.env.STRIPE_PRICE_EMPIRE),
    required: shop.billing_required,
    plan: isPaidStatus(account?.status ?? null, account?.current_period_end ?? null) ? account?.plan_id : null,
    status: account?.status ?? null,
    currentPeriodEnd: account?.current_period_end ?? null,
    canManage: Boolean(account?.stripe_customer_id),
    isSecondary: owner.shopId !== owner.rootId,
  }, { headers: { 'Cache-Control': 'no-store' } });
}
