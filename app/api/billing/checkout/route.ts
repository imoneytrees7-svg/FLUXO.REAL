import { NextRequest, NextResponse } from 'next/server';
import { authenticatedOwner, billingDatabase, billingEnabled } from '@/lib/billing-server';
import { isBillingPlan, isPaidStatus } from '@/lib/billing-plans';
import { appOrigin, isBillingOrigin, priceForPlan, stripeClient } from '@/lib/stripe-server';

export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  if (!billingEnabled()) return NextResponse.json({ error: 'Checkout em preparação.' }, { status: 503 });
  if (!process.env.STRIPE_WEBHOOK_SECRET || !process.env.STRIPE_SECRET_KEY ||
      !process.env.STRIPE_PRICE_STARTER || !process.env.STRIPE_PRICE_PRO ||
      !process.env.STRIPE_PRICE_EMPIRE || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return NextResponse.json({ error: 'Checkout ainda não configurado por completo.' }, { status: 503 });
  }
  if (!isBillingOrigin(request.headers.get('origin'))) return NextResponse.json({ error: 'Origem inválida.' }, { status: 403 });
  const owner = await authenticatedOwner();
  if (!owner) return NextResponse.json({ error: 'Entre com a conta proprietária.' }, { status: 401 });

  const body = await request.json().catch(() => null);
  if (!isBillingPlan(body?.plan)) return NextResponse.json({ error: 'Plano inválido.' }, { status: 400 });

  try {
    const db = billingDatabase();
    const stripe = stripeClient();
    const { data: account, error: readError } = await db.from('billing_accounts')
      .select('stripe_customer_id, plan_id, status, current_period_end')
      .eq('barbershop_id', owner.rootId).maybeSingle();
    if (readError) throw readError;
    if (isPaidStatus(account?.status ?? null, account?.current_period_end ?? null)) {
      return NextResponse.json({ error: 'Use Gerenciar assinatura para alterar o plano.' }, { status: 409 });
    }
    if (account?.stripe_customer_id) {
      const subscriptions = await stripe.subscriptions.list({ customer: account.stripe_customer_id, status: 'all', limit: 100 });
      if (subscriptions.data.some(subscription =>
        subscription.metadata.barbershop_id === owner.rootId &&
        (subscription.status === 'active' || subscription.status === 'trialing'))) {
        return NextResponse.json({ error: 'Já existe uma assinatura ativa. Aguarde a atualização da página ou abra o portal.' }, { status: 409 });
      }
    }

    let customerId: string = account?.stripe_customer_id;
    if (!customerId) {
      const customer = await stripe.customers.create({
        email: owner.email, metadata: { barbershop_id: owner.rootId, owner_id: owner.id },
      }, { idempotencyKey: `fluxo-real-shop-${owner.rootId}` });
      customerId = customer.id;
      const { error } = await db.from('billing_accounts').upsert({
        barbershop_id: owner.rootId, stripe_customer_id: customerId,
      }, { onConflict: 'barbershop_id' });
      if (error) throw error;
    }

    const session = await stripe.checkout.sessions.create({
      mode: 'subscription', customer: customerId,
      line_items: [{ price: priceForPlan(body.plan), quantity: 1 }],
      client_reference_id: owner.rootId,
      metadata: { barbershop_id: owner.rootId, plan: body.plan },
      subscription_data: { metadata: { barbershop_id: owner.rootId } },
      success_url: `${appOrigin()}/plano?checkout=sucesso`,
      cancel_url: `${appOrigin()}/plano?checkout=cancelado`,
      locale: 'pt-BR',
    });
    return NextResponse.json({ url: session.url });
  } catch (error) {
    console.error('[billing] checkout:', error);
    return NextResponse.json({ error: 'Não foi possível iniciar a assinatura.' }, { status: 503 });
  }
}
