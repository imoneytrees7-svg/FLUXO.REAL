'use client';

import { AppShell } from '@/components/layout/app-shell';
import { ListOrdered, Clock, TrendingUp, Bell, User, ArrowRight } from 'lucide-react';
import { cn } from '@/lib/utils';

type WaitlistEntry = {
  id: string;
  client: string;
  service: string;
  position: number;
  waitTime: string;
  notified: boolean;
  status: 'aguardando' | 'notificado' | 'confirmado';
};

const mockWaitlist: WaitlistEntry[] = [
  { id: '1', client: 'Thiago Nunes', service: 'Corte Degradê', position: 1, waitTime: '~15 min', notified: true, status: 'notificado' },
  { id: '2', client: 'Marcelo Vieira', service: 'Corte + Barba', position: 2, waitTime: '~25 min', notified: true, status: 'notificado' },
  { id: '3', client: 'Ricardo Lopes', service: 'Barba Modelada', position: 3, waitTime: '~40 min', notified: false, status: 'aguardando' },
  { id: '4', client: 'Sérgio Ramos', service: 'Corte Social', position: 4, waitTime: '~55 min', notified: false, status: 'aguardando' },
  { id: '5', client: 'Diego Fernandes', service: 'Platinado Prata', position: 5, waitTime: '~1h 10min', notified: false, status: 'aguardando' },
];

const statusConfig = {
  aguardando: { label: 'Aguardando', className: 'bg-zinc-100 text-zinc-600' },
  notificado: { label: 'Notificado', className: 'bg-couro-600/10 text-couro-700' },
  confirmado: { label: 'Confirmado', className: 'bg-emerald-50 text-emerald-600' },
} as const;

export default function FilaDeEsperaPage() {
  return (
    <AppShell>
      {/* Header */}
      <div className="mb-6">
        <div className="flex items-center gap-2 text-sm text-zinc-400 mb-1">
          <ListOrdered className="h-4 w-4" strokeWidth={1.75} />
          <span>Gestão de Antecipação</span>
        </div>
        <h1 className="font-display text-3xl font-800 text-white tracking-tight">
          Fila de Espera
        </h1>
        <p className="mt-1 text-sm text-zinc-400 max-w-md">
          Clientes aguardando vaga. Quando um horário abre, os primeiros são
          notificados simultaneamente — quem confirmar primeiro, garante.
        </p>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
        <div className="rounded-2xl bg-white p-5 shadow-card border-t-2 border-couro-600 animate-fade-in-up">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-zinc-500">Na Fila</span>
            <ListOrdered className="h-5 w-5 text-couro-600" strokeWidth={1.75} />
          </div>
          <p className="mt-2 font-display text-3xl font-700 text-chumbo-900 tnum">5</p>
        </div>
        <div className="rounded-2xl bg-white p-5 shadow-card animate-fade-in-up">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-zinc-500">Tempo Médio</span>
            <Clock className="h-5 w-5 text-couro-600" strokeWidth={1.75} />
          </div>
          <p className="mt-2 font-display text-3xl font-700 text-chumbo-900 tnum">37 min</p>
        </div>
        <div className="rounded-2xl bg-white p-5 shadow-card animate-fade-in-up">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-zinc-500">Conversão Hoje</span>
            <TrendingUp className="h-5 w-5 text-couro-600" strokeWidth={1.75} />
          </div>
          <p className="mt-2 font-display text-3xl font-700 text-chumbo-900 tnum">68%</p>
        </div>
      </div>

      {/* Waitlist */}
      <div className="rounded-2xl bg-white p-4 sm:p-6 shadow-card animate-fade-in-up">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="font-display text-xl font-700 text-chumbo-900">
            Fila Atual
          </h3>
          <button className="inline-flex items-center gap-1.5 rounded-lg bg-couro-600 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-couro-700">
            <Bell className="h-3.5 w-3.5" />
            Notificar Próximos
          </button>
        </div>

        <div className="space-y-2">
          {mockWaitlist.map((entry) => {
            const status = statusConfig[entry.status];
            return (
              <div
                key={entry.id}
                className={cn(
                  'flex items-center gap-3 sm:gap-4 rounded-xl border px-3 py-3 transition-colors',
                  entry.status === 'notificado'
                    ? 'border-couro-300 bg-couro-600/5'
                    : 'border-zinc-200 hover:bg-zinc-50'
                )}
              >
                {/* Position */}
                <div
                  className={cn(
                    'flex h-10 w-10 shrink-0 items-center justify-center rounded-full font-display text-lg font-800 tnum',
                    entry.position === 1
                      ? 'bg-couro-600 text-white'
                      : 'bg-zinc-100 text-zinc-600'
                  )}
                >
                  {entry.position}
                </div>

                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-chumbo-900 text-couro-300">
                  <User className="h-4 w-4" strokeWidth={1.75} />
                </div>

                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-chumbo-900">
                    {entry.client}
                  </p>
                  <p className="truncate text-xs text-zinc-500">{entry.service}</p>
                </div>

                <div className="hidden sm:flex flex-col items-end shrink-0">
                  <span className="flex items-center gap-1 text-sm font-medium text-chumbo-900 tnum">
                    <Clock className="h-3.5 w-3.5 text-zinc-400" />
                    {entry.waitTime}
                  </span>
                </div>

                <span
                  className={cn(
                    'shrink-0 rounded-md px-2 py-1 text-xs font-medium',
                    status.className
                  )}
                >
                  {status.label}
                </span>

                {entry.status === 'notificado' && (
                  <button className="hidden sm:inline-flex items-center gap-1 rounded-lg bg-couro-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-couro-700 shrink-0">
                    Confirmar
                    <ArrowRight className="h-3 w-3" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </AppShell>
  );
}
