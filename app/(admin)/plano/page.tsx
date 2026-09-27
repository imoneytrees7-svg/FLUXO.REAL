'use client';

import { useEffect, useState } from 'react';
import { AppShell } from '@/components/layout/app-shell';
import { OwnerGate } from '@/components/auth/owner-gate';
import { getSessionUser } from '@/lib/auth-service';
import { supabase } from '@/lib/supabase';
import { Building2, Check, Crown, Lock, Zap } from 'lucide-react';

const plans = [
  { id: 'starter', name: 'Starter', icon: Zap, price: 49, features: ['Agenda online com até 3 profissionais', 'Links de agendamento', 'Relatório financeiro básico'] },
  { id: 'pro', name: 'Pro VIP', icon: Crown, price: 97, features: ['Tudo do Starter', 'Profissionais ilimitados', 'Clientes VIP', 'Google Agenda', 'CRM e personalização'] },
  { id: 'empire', name: 'Empire', icon: Building2, price: 197, features: ['Tudo do Pro VIP', 'Múltiplas unidades', 'Comissões avançadas', 'Suporte prioritário'] },
] as const;

type PlanId = typeof plans[number]['id'];
type BillingView = { loading: boolean; error: boolean; planId: PlanId | null; periodEnd: string | null };

export default function PlanoPage() {
  const [billing, setBilling] = useState<BillingView>({ loading: true, error: false, planId: null, periodEnd: null });

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const user = await getSessionUser();
        if (user?.role !== 'owner' || !user.barbershopId) throw new Error('Proprietário não encontrado');
        const { data: shop, error: shopError } = await supabase.from('barbershops')
          .select('billing_root_id').eq('id', user.barbershopId).single();
        if (shopError) throw shopError;
        const { data: account, error: accountError } = await supabase.from('billing_accounts')
          .select('plan_id,status,current_period_end')
          .eq('barbershop_id', shop.billing_root_id || user.barbershopId).maybeSingle();
        if (accountError) throw accountError;
        const isActive = account !== null && ['active', 'trialing'].includes(account.status) &&
          !!account.current_period_end && new Date(account.current_period_end).getTime() > Date.now();
        const planId: PlanId | null = isActive && account && plans.some((plan) => plan.id === account.plan_id)
          ? account.plan_id as PlanId : null;
        if (!cancelled) setBilling({ loading: false, error: false, planId, periodEnd: planId && account ? account.current_period_end : null });
      } catch {
        if (!cancelled) setBilling({ loading: false, error: true, planId: null, periodEnd: null });
      }
    }
    void load();
    return () => { cancelled = true; };
  }, []);

  const activePlan = plans.find((plan) => plan.id === billing.planId);

  return (
    <OwnerGate>
      <AppShell>
        <div className="mb-6">
          <div className="mb-1 flex items-center gap-2 text-sm text-zinc-400"><Crown className="h-4 w-4" /> Assinatura Fluxo Real</div>
          <h1 className="font-display text-3xl font-bold text-white">Plano</h1>
          <p className="mt-1 text-sm text-zinc-400">Conheça os planos previstos para sua barbearia.</p>
        </div>
        <div className="mb-6 rounded-2xl border border-couro-600/40 bg-gradient-to-br from-chumbo-800 to-chumbo-900 p-6">
          {billing.loading ? <p className="text-sm text-zinc-300">Consultando assinatura...</p> : billing.error ? (
            <p className="text-sm text-amber-200">Não foi possível consultar sua assinatura. Tente novamente mais tarde.</p>
          ) : activePlan ? (
            <>
              <p className="text-xs font-semibold uppercase text-couro-300">Assinatura ativa</p>
              <h2 className="mt-1 font-display text-2xl font-bold text-white">{activePlan.name}</h2>
              {billing.periodEnd && <p className="mt-2 text-sm text-zinc-400">Vigência até {new Date(billing.periodEnd).toLocaleDateString('pt-BR')}</p>}
            </>
          ) : (
            <>
              <p className="text-xs font-semibold uppercase text-couro-300">Assinaturas em preparação</p>
              <h2 className="mt-1 font-display text-2xl font-bold text-white">Nenhuma assinatura ativa</h2>
              <p className="mt-2 text-sm text-zinc-400">O painel permanece disponível enquanto preparamos a contratação dos planos.</p>
            </>
          )}
        </div>
        <h3 className="mb-3 font-display text-xl font-bold text-white">Comparar planos</h3>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {plans.map((plan) => (
            <div key={plan.id} className="flex flex-col rounded-2xl border border-chumbo-700 bg-chumbo-900 p-5">
              <div className="mb-3 flex items-center gap-2"><plan.icon className="h-5 w-5 text-couro-300" /><h4 className="font-display text-lg font-bold text-white">{plan.name}</h4></div>
              <p className="mb-4"><span className="font-display text-3xl font-bold text-white">R$ {plan.price}</span><span className="text-sm text-zinc-500">/mês</span></p>
              <ul className="mb-5 flex-1 space-y-2">{plan.features.map((feature) => <li key={feature} className="flex items-start gap-2 text-xs text-zinc-300"><Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />{feature}</li>)}</ul>
              <div className="flex items-center justify-center gap-1.5 rounded-lg border border-chumbo-700 bg-chumbo-800 py-2.5 text-sm font-semibold text-zinc-400">
                {billing.planId === plan.id ? 'Plano atual' : <><Lock className="h-3.5 w-3.5" /> Contratação em preparação</>}
              </div>
            </div>
          ))}
        </div>
      </AppShell>
    </OwnerGate>
  );
}
