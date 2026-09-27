'use client';

import { AppShell } from '@/components/layout/app-shell';
import { OwnerGate } from '@/components/auth/owner-gate';
import { Building2, Check, Crown, Lock, Zap } from 'lucide-react';

const plans = [
  { name: 'Starter', icon: Zap, price: 49, features: ['Agenda online com até 3 profissionais', 'Links de agendamento', 'Relatório financeiro básico'] },
  { name: 'Pro VIP', icon: Crown, price: 97, features: ['Tudo do Starter', 'Profissionais ilimitados', 'Clientes VIP', 'Google Agenda', 'CRM e personalização'] },
  { name: 'Empire', icon: Building2, price: 197, features: ['Tudo do Pro VIP', 'Múltiplas unidades', 'Comissões avançadas', 'Suporte prioritário'] },
] as const;

export default function PlanoPage() {
  return (
    <OwnerGate>
      <AppShell>
        <div className="mb-6">
          <div className="mb-1 flex items-center gap-2 text-sm text-zinc-400"><Crown className="h-4 w-4" /> Assinatura Fluxo Real</div>
          <h1 className="font-display text-3xl font-bold text-white">Plano</h1>
          <p className="mt-1 text-sm text-zinc-400">Conheça os planos previstos para sua barbearia.</p>
        </div>
        <div className="mb-6 rounded-2xl border border-couro-600/40 bg-gradient-to-br from-chumbo-800 to-chumbo-900 p-6">
          <p className="text-xs font-semibold uppercase text-couro-300">Assinaturas em preparação</p>
          <h2 className="mt-1 font-display text-2xl font-bold text-white">Nenhuma assinatura ativa</h2>
          <p className="mt-2 text-sm text-zinc-400">O painel permanece disponível enquanto preparamos a contratação dos planos.</p>
        </div>
        <h3 className="mb-3 font-display text-xl font-bold text-white">Comparar planos</h3>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {plans.map((plan) => (
            <div key={plan.name} className="flex flex-col rounded-2xl border border-chumbo-700 bg-chumbo-900 p-5">
              <div className="mb-3 flex items-center gap-2"><plan.icon className="h-5 w-5 text-couro-300" /><h4 className="font-display text-lg font-bold text-white">{plan.name}</h4></div>
              <p className="mb-4"><span className="font-display text-3xl font-bold text-white">R$ {plan.price}</span><span className="text-sm text-zinc-500">/mês</span></p>
              <ul className="mb-5 flex-1 space-y-2">{plan.features.map((feature) => <li key={feature} className="flex items-start gap-2 text-xs text-zinc-300"><Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />{feature}</li>)}</ul>
              <div className="flex items-center justify-center gap-1.5 rounded-lg border border-chumbo-700 bg-chumbo-800 py-2.5 text-sm font-semibold text-zinc-400">
                <Lock className="h-3.5 w-3.5" /> Contratação em preparação
              </div>
            </div>
          ))}
        </div>
      </AppShell>
    </OwnerGate>
  );
}
