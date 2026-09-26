import Stripe from 'stripe';
import type { BillingPlan } from './billing-plans';

export function stripeClient(): Stripe {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new Error('STRIPE_SECRET_KEY não configurada.');
  return new Stripe(key);
}

export function priceForPlan(plan: BillingPlan): string {
  const name = {
    starter: 'STRIPE_PRICE_STARTER',
    pro: 'STRIPE_PRICE_PRO',
    empire: 'STRIPE_PRICE_EMPIRE',
  }[plan];
  const price = process.env[name];
  if (!price?.startsWith('price_')) throw new Error(`${name} não configurado.`);
  return price;
}

export function planForPrice(price: string): BillingPlan | null {
  if (price === process.env.STRIPE_PRICE_STARTER) return 'starter';
  if (price === process.env.STRIPE_PRICE_PRO) return 'pro';
  if (price === process.env.STRIPE_PRICE_EMPIRE) return 'empire';
  return null;
}

export const appOrigin = () => process.env.APP_ORIGIN || 'https://fluxoreal.net.br';

export function isBillingOrigin(origin: string | null): boolean {
  if (!origin) return false;
  try {
    const expected = new URL(appOrigin());
    const incoming = new URL(origin);
    const baseHost = expected.hostname.replace(/^www\./, '');
    return incoming.protocol === expected.protocol && incoming.port === expected.port &&
      (incoming.hostname === baseHost || incoming.hostname === `www.${baseHost}`);
  } catch {
    return false;
  }
}
