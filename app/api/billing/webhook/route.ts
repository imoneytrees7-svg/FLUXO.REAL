import { NextRequest, NextResponse } from 'next/server';
import type Stripe from 'stripe';
import { billingDatabase, billingEnabled } from '@/lib/billing-server';
import { planForPrice, stripeClient } from '@/lib/stripe-server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const idOf = (value: string | { id: string } | null | undefined) =>
  typeof value === 'string' ? value : value?.id ?? null;

async function reconcileCustomer(customerId: string, paymentConfirmed: boolean, paidInvoiceId?: string) {
  const db = billingDatabase();
  const { data: account, error } = await db.from('billing_accounts')
    .select('barbershop_id, stripe_subscription_id, plan_id, stripe_price_id')
    .eq('stripe_customer_id', customerId).maybeSingle();
  if (error) throw error;
  if (!account) throw new Error('Cliente de cobrança sem barbearia associada.');

  const stripe = stripeClient();
  const list = await stripe.subscriptions.list({ customer: customerId, status: 'all', limit: 100 });
  const subscriptions = list.data.filter(s => s.metadata.barbershop_id === account.barbershop_id);
  const chosen = subscriptions.find(s => s.status === 'active' || s.status === 'trialing')
    ?? subscriptions[0];
  if (!chosen) return;

  const price = chosen.items.data[0]?.price.id ?? null;
  const nextPlan = price ? planForPrice(price) : null;
  const latestInvoice = idOf(chosen.latest_invoice);
  // An upgrade is provisioned only after its invoice is paid. An unrelated
  // renewal or a pending proration must not unlock the higher tier.
  const promote = paymentConfirmed && (!paidInvoiceId || latestInvoice === paidInvoiceId);
  const itemEnd = chosen.items.data[0]?.current_period_end;
  const update = {
    stripe_subscription_id: chosen.id,
    status: chosen.status,
    current_period_end: itemEnd ? new Date(itemEnd * 1000).toISOString() : null,
    updated_at: new Date().toISOString(),
    ...(promote && nextPlan ? { plan_id: nextPlan, stripe_price_id: price } : {}),
  };
  const { error: writeError } = await db.from('billing_accounts')
    .update(update).eq('barbershop_id', account.barbershop_id)
    .eq('stripe_customer_id', customerId);
  if (writeError) throw writeError;
  // Existing shops retain their legacy access until they voluntarily pay.
  // Once subscribed, a later cancellation follows the same rules as new shops.
  if (promote && nextPlan && (chosen.status === 'active' || chosen.status === 'trialing')) {
    const { error: shopError } = await db.from('barbershops')
      .update({ billing_required: true }).eq('id', account.barbershop_id);
    if (shopError) throw shopError;
  }
}

export async function POST(request: NextRequest) {
  if (!billingEnabled()) return NextResponse.json({ error: 'Cobrança inativa.' }, { status: 503 });
  const signature = request.headers.get('stripe-signature');
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!signature || !secret) return NextResponse.json({ error: 'Assinatura ausente.' }, { status: 400 });

  let event: Stripe.Event;
  try {
    event = stripeClient().webhooks.constructEvent(await request.text(), signature, secret);
  } catch {
    return NextResponse.json({ error: 'Assinatura inválida.' }, { status: 400 });
  }

  try {
    switch (event.type) {
      case 'checkout.session.completed': {
        const session = event.data.object;
        if (session.mode === 'subscription') {
          const customerId = idOf(session.customer);
          if (customerId) await reconcileCustomer(customerId, session.payment_status === 'paid');
        }
        break;
      }
      case 'invoice.paid': {
        const invoice = event.data.object;
        const customerId = idOf(invoice.customer);
        if (customerId) await reconcileCustomer(customerId, true, invoice.id);
        break;
      }
      case 'customer.subscription.created':
      case 'customer.subscription.updated':
      case 'customer.subscription.deleted': {
        const sub = event.data.object;
        const customerId = idOf(sub.customer);
        if (customerId) await reconcileCustomer(customerId, false);
        break;
      }
      case 'invoice.payment_failed': {
        const customerId = idOf(event.data.object.customer);
        if (customerId) await reconcileCustomer(customerId, false);
        break;
      }
      default: break;
    }
    return NextResponse.json({ received: true });
  } catch (error) {
    console.error('[billing] webhook failed:', event.id, error);
    return NextResponse.json({ error: 'Sincronização temporariamente indisponível.' }, { status: 503 });
  }
}
