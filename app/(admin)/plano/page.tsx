'use client';

import { useEffect, useState } from 'react';
import { AppShell } from '@/components/layout/app-shell';
import { OwnerGate } from '@/components/auth/owner-gate';
import { Check, Crown, Sparkles, Zap, Building2 } from 'lucide-react';
import { cn } from '@/lib/utils';

type PlanId = 'starter' | 'pro' | 'empire';

type Plan = {
  id: PlanId;
  name: string;
  icon: typeof Zap;
  price: number;
  highlight?: boolean;
  features: string[];
};

const PLANS: Plan[] = [
  {
    id: 'starter',
    name: 'Starter',
    icon: Zap,
    price: 49,
    features: [
      'Agenda online com 3 profissionais',
      'Links de agendamento por WhatsApp',
      'Lembretes manuais',
      'Relatório financeiro básico',
    ],
  },
  {
    id: 'pro',
    name: 'Pro VIP',
    icon: Crown,
    price: 97,
    highlight: true,
    features: [
      'Tudo do Starter',
      'Profissionais ilimitados',
      'Clientes VIP e links exclusivos',
      'Google Calendar integrado',
      'CRM e reativação de clientes',
      'White-label (marca e cores)',
    ],
  },
  {
    id: 'empire',
    name: 'Empire',
    icon: Building2,
    price: 197,
    features: [
      'Tudo do Pro VIP',
      'Múltiplas unidades',
      'Comissões avançadas',
      'Suporte prioritário',
      'Gerente de conta dedicado',
    ],
  },
];

const STATUS_DAYS_LEFT = 18;

function nextBillingDate(): string {
  const d = new Date();
  d.setDate(d.getDate() + STATUS_DAYS_LEFT);
  return d.toLocaleDateString('pt-BR');
}

export default function PlanoPage() {
  const [currentPlan, setCurrentPlan] = useState<PlanId>('pro');
  const [pendingPlan, setPendingPlan] = useState<Plan | null>(null);

  const activePlan = PLANS.find((p) => p.id === currentPlan)!;

  return (
    <OwnerGate>
      <AppShell>
        <div className="mb-6">
          <div className="mb-1 flex items-center gap-2 text-sm text-zinc-400">
            <Crown className="h-4 w-4" strokeWidth={1.75} />
            <span>Assinatura Fluxo Real</span>
          </div>
          <h1 className="font-display text-3xl font-800 text-white tracking-tight">Plano</h1>
          <p className="mt-1 max-w-md text-sm text-zinc-400">
            Acompanhe sua assinatura e faça upgrade quando sua barbearia crescer.
          </p>
        </div>

        {/* Current subscription card */}
        <div className="mb-6 rounded-2xl border border-couro-600/40 bg-gradient-to-br from-chumbo-800 to-chumbo-900 p-6 animate-fade-in-up">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-4">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-couro-600 text-chumbo-950">
                <activePlan.icon className="h-7 w-7" strokeWidth={1.75} />
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-couro-300">
                  Plano Ativo
                </p>
                <h2 className="font-display text-2xl font-800 text-white">
                  {activePlan.name} — R$ {activePlan.price},00/mês
                </h2>
                <p className="mt-0.5 text-xs text-zinc-400">
                  Próxima cobrança: {nextBillingDate()} • {STATUS_DAYS_LEFT} dias restantes
                </p>
              </div>
            </div>
            <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-emerald-500/15 px-3 py-1.5 text-xs font-bold text-emerald-400">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
              Ativo
            </span>
          </div>
        </div>

        {/* Comparison */}
        <h3 className="mb-3 font-display text-xl font-700 text-white">Comparar Planos</h3>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {PLANS.map((plan) => {
            const isCurrent = plan.id === currentPlan;
            return (
              <div
                key={plan.id}
                className={cn(
                  'relative flex flex-col rounded-2xl border bg-chumbo-900 p-5 transition-colors animate-fade-in-up',
                  isCurrent ? 'border-couro-500' : 'border-chumbo-700 hover:border-chumbo-700/80',
                )}
              >
                {plan.highlight && !isCurrent && (
                  <span className="absolute -top-2.5 left-4 inline-flex items-center gap-1 rounded-full bg-couro-600 px-2 py-0.5 text-[10px] font-bold text-chumbo-950">
                    <Sparkles className="h-2.5 w-2.5" />
                    Mais popular
                  </span>
                )}
                {isCurrent && (
                  <span className="absolute -top-2.5 left-4 inline-flex items-center gap-1 rounded-full bg-emerald-500 px-2 py-0.5 text-[10px] font-bold text-chumbo-950">
                    <Check className="h-2.5 w-2.5" />
                    Seu plano
                  </span>
                )}

                <div className="mb-3 flex items-center gap-2">
                  <div
                    className={cn(
                      'flex h-9 w-9 items-center justify-center rounded-lg',
                      isCurrent ? 'bg-couro-600 text-chumbo-950' : 'bg-chumbo-800 text-couro-300',
                    )}
                  >
                    <plan.icon className="h-4.5 w-4.5" strokeWidth={1.75} />
                  </div>
                  <h4 className="font-display text-lg font-700 text-white">{plan.name}</h4>
                </div>

                <p className="mb-4">
                  <span className="font-display text-3xl font-800 text-white tnum">R$ {plan.price}</span>
                  <span className="text-sm text-zinc-500">/mês</span>
                </p>

                <ul className="mb-5 flex-1 space-y-2">
                  {plan.features.map((feature) => (
                    <li key={feature} className="flex items-start gap-2 text-xs text-zinc-300">
                      <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" strokeWidth={2} />
                      {feature}
                    </li>
                  ))}
                </ul>

                <button
                  onClick={() => !isCurrent && setPendingPlan(plan)}
                  disabled={isCurrent}
                  className={cn(
                    'w-full rounded-lg py-2.5 text-sm font-bold transition-colors',
                    isCurrent
                      ? 'cursor-default border border-chumbo-700 text-zinc-500'
                      : plan.id === 'empire'
                        ? 'bg-couro-600 text-white hover:bg-couro-500'
                        : 'border border-couro-500 text-couro-300 hover:bg-couro-600/10',
                  )}
                >
                  {isCurrent ? 'Plano atual' : 'Fazer Upgrade / Alterar Plano'}
                </button>
              </div>
            );
          })}
        </div>

        {/* Mock confirmation dialog */}
        {pendingPlan && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-chumbo-950/80 px-4">
            <div className="w-full max-w-sm rounded-2xl border border-chumbo-700 bg-chumbo-900 p-6 animate-fade-in-up">
              <div className="mb-4 flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-couro-600 text-chumbo-950">
                  <pendingPlan.icon className="h-5 w-5" />
                </div>
                <div>
                  <h4 className="font-display text-lg font-700 text-white">Alterar para {pendingPlan.name}?</h4>
                  <p className="text-xs text-zinc-500">R$ {pendingPlan.price},00/mês</p>
                </div>
              </div>
              <p className="mb-5 text-sm text-zinc-400">
                Simulação: em produção, aqui você seria levado ao checkout seguro para
                confirmar a mudança de plano.
              </p>
              <div className="flex gap-2">
                <button
                  onClick={() => setPendingPlan(null)}
                  className="flex-1 rounded-lg border border-chumbo-700 py-2.5 text-sm font-semibold text-zinc-300 transition-colors hover:bg-chumbo-800"
                >
                  Cancelar
                </button>
                <button
                  onClick={() => {
                    setCurrentPlan(pendingPlan.id);
                    setPendingPlan(null);
                  }}
                  className="flex-1 rounded-lg bg-couro-600 py-2.5 text-sm font-bold text-chumbo-950 transition-colors hover:bg-couro-500"
                >
                  Confirmar Mudança
                </button>
              </div>
            </div>
          </div>
        )}
      </AppShell>
    </OwnerGate>
  );
}
