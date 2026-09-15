'use client';

import { OwnerGate } from '@/components/auth/owner-gate';
import { useState } from 'react';
import { AppShell } from '@/components/layout/app-shell';
import { Megaphone, Plus, MessageSquare, Clock, Heart, Cake, MoreHorizontal, Power } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { LucideIcon } from 'lucide-react';

type Automation = {
  id: string;
  title: string;
  description: string;
  channel: string;
  trigger: string;
  icon: LucideIcon;
  active: boolean;
  reach: number;
};

const mockAutomations: Automation[] = [
  {
    id: '1',
    title: 'Lembrete 24h (WhatsApp)',
    description: 'Lembrete automático enviado 24 horas antes do agendamento, reduzindo no-shows em até 60%.',
    channel: 'WhatsApp',
    trigger: '24h antes do agendamento',
    icon: Clock,
    active: true,
    reach: 128,
  },
  {
    id: '2',
    title: 'Recuperação de Cliente Inativo (30 dias)',
    description: 'Mensagem de reativação com cupom de desconto para clientes que não voltam há 30+ dias.',
    channel: 'WhatsApp',
    trigger: '30 dias sem agendamento',
    icon: Heart,
    active: true,
    reach: 42,
  },
  {
    id: '3',
    title: 'Mensagem de Aniversário',
    description: 'Parabéns personalizado com oferta de corte grátis no mês do aniversário.',
    channel: 'WhatsApp',
    trigger: 'Data de aniversário',
    icon: Cake,
    active: true,
    reach: 15,
  },
  {
    id: '4',
    title: 'Confirmação Pós-Atendimento',
    description: 'Solicitação de avaliação e agradecimento 1 hora após o atendimento.',
    channel: 'WhatsApp',
    trigger: '1h após atendimento',
    icon: MessageSquare,
    active: false,
    reach: 0,
  },
];

export default function MarketingPage() {
  const [automations, setAutomations] = useState(mockAutomations);

  const toggle = (id: string) =>
    setAutomations((prev) =>
      prev.map((a) => (a.id === id ? { ...a, active: !a.active } : a))
    );

  const activeCount = automations.filter((a) => a.active).length;
  const totalReach = automations.reduce((sum, a) => sum + a.reach, 0);

  return (
    <OwnerGate>
    <AppShell>
      {/* Header */}
      <div className="mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-sm text-zinc-400 mb-1">
            <Megaphone className="h-4 w-4" strokeWidth={1.75} />
            <span>Automações e Retenção</span>
          </div>
          <h1 className="font-display text-3xl font-800 text-white tracking-tight">
            Marketing
          </h1>
          <p className="mt-1 text-sm text-zinc-400 max-w-md">
            Campanhas automatizadas via WhatsApp para manter clientes ativos e
            reduzir faltas.
          </p>
        </div>
        <button className="inline-flex items-center gap-1.5 rounded-lg bg-couro-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-couro-700 shrink-0">
          <Plus className="h-4 w-4" strokeWidth={2} />
          Criar Nova Campanha
        </button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
        <div className="rounded-2xl bg-white p-5 shadow-card border-t-2 border-couro-600 animate-fade-in-up">
          <span className="text-sm font-medium text-zinc-500">Automações Ativas</span>
          <p className="mt-2 font-display text-3xl font-700 text-chumbo-900 tnum">
            {activeCount}
          </p>
        </div>
        <div className="rounded-2xl bg-white p-5 shadow-card animate-fade-in-up">
          <span className="text-sm font-medium text-zinc-500">Clientes Alcançados (mês)</span>
          <p className="mt-2 font-display text-3xl font-700 text-chumbo-900 tnum">
            {totalReach}
          </p>
        </div>
        <div className="rounded-2xl bg-white p-5 shadow-card animate-fade-in-up">
          <span className="text-sm font-medium text-zinc-500">Redução de No-shows</span>
          <p className="mt-2 font-display text-3xl font-700 text-chumbo-900 tnum">58%</p>
        </div>
      </div>

      {/* Automations list */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {automations.map((auto) => {
          const Icon = auto.icon;
          return (
            <div
              key={auto.id}
              className={cn(
                'rounded-2xl bg-white p-5 shadow-card transition-all duration-300 animate-fade-in-up',
                auto.active ? 'ring-1 ring-couro-300' : 'opacity-75'
              )}
            >
              <div className="flex items-start gap-4">
                <div
                  className={cn(
                    'flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition-colors',
                    auto.active
                      ? 'bg-couro-600 text-white'
                      : 'bg-zinc-100 text-zinc-400'
                  )}
                >
                  <Icon className="h-5 w-5" strokeWidth={1.75} />
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-chumbo-900 truncate">
                      {auto.title}
                    </h3>
                    <button className="flex h-7 w-7 items-center justify-center rounded-lg text-zinc-400 hover:bg-zinc-100 hover:text-zinc-600 transition-colors shrink-0">
                      <MoreHorizontal className="h-4 w-4" />
                    </button>
                  </div>
                  <p className="mt-1 text-xs text-zinc-500 leading-relaxed">
                    {auto.description}
                  </p>

                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1 rounded-md bg-zinc-100 px-2 py-1 text-xs font-medium text-zinc-600">
                      <MessageSquare className="h-3 w-3" />
                      {auto.channel}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-md bg-zinc-100 px-2 py-1 text-xs font-medium text-zinc-600">
                      <Clock className="h-3 w-3" />
                      {auto.trigger}
                    </span>
                    {auto.active && (
                      <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-1 text-xs font-medium text-emerald-600">
                        {auto.reach} contatos/mês
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Toggle */}
              <div className="mt-4 flex items-center justify-between border-t border-zinc-100 pt-3">
                <span
                  className={cn(
                    'text-xs font-medium',
                    auto.active ? 'text-emerald-600' : 'text-zinc-400'
                  )}
                >
                  {auto.active ? 'Ativa' : 'Pausada'}
                </span>
                <button
                  onClick={() => toggle(auto.id)}
                  className={cn(
                    'relative inline-flex h-6 w-11 items-center rounded-full transition-colors',
                    auto.active ? 'bg-couro-600' : 'bg-zinc-300'
                  )}
                  role="switch"
                  aria-checked={auto.active}
                  aria-label={`Alternar ${auto.title}`}
                >
                  <span
                    className={cn(
                      'inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform',
                      auto.active ? 'translate-x-6' : 'translate-x-1'
                    )}
                  />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </AppShell>
    </OwnerGate>
  );
}
