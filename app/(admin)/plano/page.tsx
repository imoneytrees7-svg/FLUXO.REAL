'use client';

import { useCallback, useEffect, useState } from 'react';
import { AppShell } from '@/components/layout/app-shell';
import { OwnerGate } from '@/components/auth/owner-gate';
import { Check, Crown, Zap, Building2, Loader2 } from 'lucide-react';
import { BILLING_PLANS, type BillingPlan, type BillingState } from '@/lib/billing-plans';

const icons = { starter: Zap, pro: Crown, empire: Building2 };
const plans: BillingPlan[] = ['starter', 'pro', 'empire'];

export default function PlanoPage() {
  const [state, setState] = useState<BillingState | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const response = await fetch('/api/billing/status', { cache: 'no-store' });
      if (!response.ok) throw new Error('Não foi possível consultar a assinatura.');
      setState(await response.json() as BillingState);
      setError('');
    } catch { setError('Não foi possível consultar a assinatura. Atualize a página.'); }
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);

  async function openBilling(plan?: BillingPlan) {
    setError('');
    setBusy(true);
    try {
      const response = await fetch(plan ? '/api/billing/checkout' : '/api/billing/portal', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(plan ? { plan } : {}),
      });
      const data = await response.json();
      if (!response.ok || !data.url) throw new Error(data.error || 'Não foi possível abrir o checkout.');
      window.location.assign(data.url);
    } catch (e) { setError(e instanceof Error ? e.message : 'Tente novamente.'); setBusy(false); }
  }

  const current = state?.plan ? BILLING_PLANS[state.plan] : null;

  return (
    <OwnerGate>
      <AppShell>
        <div className="mb-6">
          <div className="mb-1 flex items-center gap-2 text-sm text-couro-300"><Crown className="h-4 w-4" /> Assinatura Fluxo Real</div>
          <h1 className="font-display text-3xl font-800 text-white">Escolha seu plano</h1>
          <p className="mt-2 text-sm text-zinc-400">A cobrança é mensal. Seu acesso muda após a confirmação do pagamento.</p>
        </div>

        {!state && !error && <p className="flex items-center gap-2 text-zinc-400"><Loader2 className="h-4 w-4 animate-spin" /> Consultando assinatura...</p>}
        {error && <p role="alert" className="mb-5 rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-sm text-red-300">{error}</p>}
        {state && (
          <>
            <div className="mb-7 rounded-xl border border-chumbo-700 bg-chumbo-800 p-5">
              <p className="text-xs uppercase tracking-widest text-couro-300">Situação da conta</p>
              <p className="mt-2 text-lg font-bold text-white">{current ? `${current.name} — R$ ${current.price},00/mês` : state.required ? 'Selecione um plano para ativar o dashboard' : 'Acesso existente sem assinatura vinculada'}</p>
              {state.currentPeriodEnd && current && <p className="mt-1 text-sm text-zinc-400">Período pago até {new Date(state.currentPeriodEnd).toLocaleDateString('pt-BR')}</p>}
              {!state.configured && <p className="mt-2 text-sm text-amber-400">Checkout em preparação. Os planos ainda não estão disponíveis para compra.</p>}
              {state.canManage && state.configured && <button disabled={busy} onClick={() => void openBilling()} className="mt-4 rounded-lg border border-couro-600 px-4 py-2 text-sm font-semibold text-couro-300 disabled:opacity-50">Gerenciar assinatura, cartão ou cancelamento</button>}
            </div>

            <h2 className="mb-4 font-display text-xl font-bold text-white">Comparar planos</h2>
            <div className="grid gap-4 md:grid-cols-3">
              {plans.map(id => {
                const plan = BILLING_PLANS[id];
                const Icon = icons[id];
                const selected = state.plan === id;
                const existing = Boolean(state.plan && state.canManage);
                return <div key={id} className={`flex flex-col rounded-2xl border bg-chumbo-900 p-5 ${selected ? 'border-couro-500' : 'border-chumbo-700'}`}>
                  <div className="flex items-center gap-2 text-couro-300"><Icon className="h-5 w-5" /><h3 className="font-display text-lg font-bold text-white">{plan.name}</h3></div>
                  <p className="my-4"><span className="font-display text-3xl font-bold text-white">R$ {plan.price}</span><span className="text-sm text-zinc-500">/mês</span></p>
                  <ul className="mb-6 flex-1 space-y-2">{plan.features.map(feature => <li key={feature} className="flex gap-2 text-xs text-zinc-300"><Check className="h-4 w-4 shrink-0 text-emerald-400" />{feature}</li>)}</ul>
                  <button disabled={busy || !state.configured || selected} onClick={() => void openBilling(existing ? undefined : id)} className="rounded-lg bg-couro-600 px-4 py-2.5 text-sm font-bold text-chumbo-950 disabled:cursor-not-allowed disabled:opacity-50">{selected ? 'Plano atual' : existing ? 'Alterar no portal de assinatura' : 'Assinar agora'}</button>
                </div>;
              })}
            </div>
          </>
        )}
      </AppShell>
    </OwnerGate>
  );
}
