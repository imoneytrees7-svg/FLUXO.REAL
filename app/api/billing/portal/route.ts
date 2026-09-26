import { NextRequest, NextResponse } from 'next/server';
import { authenticatedOwner, billingDatabase, billingEnabled } from '@/lib/billing-server';
import { appOrigin, isBillingOrigin, stripeClient } from '@/lib/stripe-server';

export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  if (!billingEnabled()) return NextResponse.json({ error: 'Portal em preparação.' }, { status: 503 });
  if (!isBillingOrigin(request.headers.get('origin'))) return NextResponse.json({ error: 'Origem inválida.' }, { status: 403 });
  const owner = await authenticatedOwner();
  if (!owner) return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 });
  try {
    const { data: account, error } = await billingDatabase().from('billing_accounts')
      .select('stripe_customer_id').eq('barbershop_id', owner.rootId).maybeSingle();
    if (error || !account?.stripe_customer_id) return NextResponse.json({ error: 'Assinatura não encontrada.' }, { status: 404 });
    const session = await stripeClient().billingPortal.sessions.create({
      customer: account.stripe_customer_id,
      return_url: `${appOrigin()}/plano`,
    });
    return NextResponse.json({ url: session.url });
  } catch (error) {
    console.error('[billing] portal:', error);
    return NextResponse.json({ error: 'Não foi possível abrir a gestão da assinatura.' }, { status: 503 });
  }
}
