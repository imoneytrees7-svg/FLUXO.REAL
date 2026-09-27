'use client';

import { OwnerGate } from '@/components/auth/owner-gate';
import { AppShell } from '@/components/layout/app-shell';
import { Clock, Heart, Cake, Megaphone } from 'lucide-react';

const plannedCampaigns = [
  { title: 'Lembrete de agendamento', description: 'Envio automático antes do horário marcado.', icon: Clock },
  { title: 'Reativação de clientes', description: 'Contato com clientes que não retornaram recentemente.', icon: Heart },
  { title: 'Mensagem de aniversário', description: 'Mensagem personalizada no aniversário do cliente.', icon: Cake },
];

export default function MarketingPage() {
  return (
    <OwnerGate>
      <AppShell>
        <div className="mb-6 flex items-center gap-2 text-sm text-zinc-400"><Megaphone className="h-4 w-4" /> Automações e retenção</div>
        <h1 className="font-display text-3xl font-bold text-white">Marketing</h1>
        <p className="mt-2 max-w-xl text-sm text-zinc-400">As campanhas automáticas estão em preparação. Nenhuma mensagem é enviada por esta tela neste momento.</p>
        <div className="mt-8 grid gap-4 md:grid-cols-3">
          {plannedCampaigns.map(({ title, description, icon: Icon }) => (
            <article key={title} className="rounded-2xl border border-chumbo-700 bg-chumbo-900 p-5">
              <Icon className="mb-4 h-6 w-6 text-couro-300" />
              <h2 className="text-base font-semibold text-white">{title}</h2>
              <p className="mt-2 text-sm text-zinc-400">{description}</p>
              <span className="mt-5 inline-block rounded-full bg-couro-600/15 px-3 py-1 text-xs font-semibold text-couro-300">Em preparação</span>
            </article>
          ))}
        </div>
      </AppShell>
    </OwnerGate>
  );
}
