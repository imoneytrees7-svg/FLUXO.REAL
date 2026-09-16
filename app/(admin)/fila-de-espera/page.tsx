'use client';

import { useEffect, useMemo, useState } from 'react';
import { ListOrdered, Clock, TrendingUp, Bell, User, ArrowRight, CalendarClock, Plus } from 'lucide-react';
import { cn } from '@/lib/utils';
import { AppShell } from '@/components/layout/app-shell';
import { getBookingStore, todayIso } from '@/lib/booking-store';
import type { AdminAppointment } from '@/lib/booking-store';

type QueueEntry = {
  id: string;
  client: string;
  service: string;
  position: number;
  time: string;
  isVip: boolean;
  status: AdminAppointment['status'];
};

const statusConfig = {
  agendado: { label: 'Agendado', className: 'bg-zinc-100 text-zinc-600' },
  confirmado: { label: 'Confirmado', className: 'bg-emerald-50 text-emerald-600' },
  notificado: { label: 'Notificado', className: 'bg-couro-600/10 text-couro-700' },
} as const;

export default function FilaDeEsperaPage() {
  const store = getBookingStore();
  const [version, setVersion] = useState(0);
  const [notifiedIds, setNotifiedIds] = useState<Set<string>>(new Set());

  useEffect(
    () => store.subscribe(() => setVersion((v) => v + 1)),
    [store],
  );

  const queue = useMemo<QueueEntry[]>(() => {
    void version;
    const today = todayIso();
    return store
      .getAppointments()
      .filter((a) => a.dateIso === today && (a.status === 'agendado' || a.status === 'confirmado'))
      .sort((a, b) => a.time.localeCompare(b.time))
      .map((a, i) => ({
        id: a.id,
        client: a.client,
        service: a.service || 'Serviço',
        position: i + 1,
        time: a.time,
        isVip: a.isVip,
        status: a.status,
      }));
  }, [store, version]);

  const stats = useMemo(() => {
    const inQueue = queue.length;
    const confirmed = queue.filter((e) => e.status === 'confirmado').length;
    const conversion = inQueue === 0 ? 0 : Math.round((confirmed / inQueue) * 100);
    return { inQueue, conversion };
  }, [queue]);

  const notified = Array.from(notifiedIds).filter((id) => queue.some((e) => e.id === id)).slice(0, 3);

  const handleNotifyNext = () => {
    const next = queue.filter((e) => !notifiedIds.has(e.id)).slice(0, 3);
    if (next.length === 0) return;
    setNotifiedIds((prev) => new Set([...Array.from(prev), ...next.map((e) => e.id)]));
  };

  return (
    <AppShell>
      {/* Header */}
      <div className="mb-6">
        <div className="mb-1 flex items-center gap-2 text-sm text-zinc-400">
          <ListOrdered className="h-4 w-4" strokeWidth={1.75} />
          <span>Gestão de Antecipação</span>
        </div>
        <h1 className="font-display text-3xl font-800 text-white tracking-tight">
          Fila de Espera
        </h1>
        <p className="mt-1 max-w-md text-sm text-zinc-400">
          Atendimentos de hoje em ordem de horário. Quando um horário abre, os
          primeiros são notificados — quem confirmar primeiro, garante.
        </p>
      </div>

      {/* Stats */}
      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="animate-fade-in-up rounded-2xl border-t-2 border-couro-600 bg-white p-5 shadow-card">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-zinc-500">Na Fila Hoje</span>
            <ListOrdered className="h-5 w-5 text-couro-600" strokeWidth={1.75} />
          </div>
          <p className="mt-2 font-display text-3xl font-700 text-chumbo-900 tnum">
            {stats.inQueue}
          </p>
        </div>
        <div className="animate-fade-in-up rounded-2xl bg-white p-5 shadow-card">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-zinc-500">Próximo Horário</span>
            <Clock className="h-5 w-5 text-couro-600" strokeWidth={1.75} />
          </div>
          <p className="mt-2 font-display text-3xl font-700 text-chumbo-900 tnum">
            {queue.length > 0 ? queue[0].time : '—'}
          </p>
        </div>
        <div className="animate-fade-in-up rounded-2xl bg-white p-5 shadow-card">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-zinc-500">Confirmados</span>
            <TrendingUp className="h-5 w-5 text-couro-600" strokeWidth={1.75} />
          </div>
          <p className="mt-2 font-display text-3xl font-700 text-chumbo-900 tnum">
            {stats.conversion}%
          </p>
        </div>
      </div>

      {/* Waitlist */}
      <div className="animate-fade-in-up rounded-2xl bg-white p-4 shadow-card sm:p-6">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="font-display text-xl font-700 text-chumbo-900">Fila Atual</h3>
          <button
            onClick={handleNotifyNext}
            disabled={notified.length >= 3 || queue.length === 0}
            className="inline-flex items-center gap-1.5 rounded-lg bg-couro-600 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-couro-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Bell className="h-3.5 w-3.5" />
            Notificar Próximos
          </button>
        </div>

        {queue.length === 0 ? (
          <div className="flex flex-col items-center py-14 text-center">
            <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-zinc-100">
              <CalendarClock className="h-6 w-6 text-zinc-400" strokeWidth={1.75} />
            </div>
            <p className="text-sm font-semibold text-chumbo-900">
              Sua fila de espera está vazia no momento
            </p>
            <p className="mt-1 max-w-[280px] text-xs text-zinc-500">
              Quando clientes agendarem para hoje, eles aparecem aqui em ordem de
              horário, prontos para notificação.
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {queue.map((entry) => {
              const wasNotified = notifiedIds.has(entry.id);
              const status = wasNotified
                ? statusConfig.notificado
                : statusConfig[entry.status as keyof typeof statusConfig] ?? statusConfig.agendado;
              return (
                <div
                  key={entry.id}
                  className={cn(
                    'flex items-center gap-3 rounded-xl border px-3 py-3 transition-colors sm:gap-4',
                    wasNotified
                      ? 'border-couro-300 bg-couro-600/5'
                      : 'border-zinc-200 hover:bg-zinc-50',
                  )}
                >
                  <div
                    className={cn(
                      'flex h-10 w-10 shrink-0 items-center justify-center rounded-full font-display text-lg font-800 tnum',
                      entry.position === 1
                        ? 'bg-couro-600 text-white'
                        : 'bg-zinc-100 text-zinc-600',
                    )}
                  >
                    {entry.position}
                  </div>

                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-chumbo-900 text-couro-300">
                    <User className="h-4 w-4" strokeWidth={1.75} />
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <p className="truncate text-sm font-semibold text-chumbo-900">
                        {entry.client}
                      </p>
                      {entry.isVip && (
                        <span className="shrink-0 rounded-md bg-couro-600/15 px-1.5 py-0.5 text-[10px] font-bold text-couro-700">
                          VIP
                        </span>
                      )}
                    </div>
                    <p className="truncate text-xs text-zinc-500">
                      {entry.service} · {entry.time}
                    </p>
                  </div>

                  <span
                    className={cn(
                      'shrink-0 rounded-md px-2 py-1 text-xs font-medium',
                      status.className,
                    )}
                  >
                    {status.label}
                  </span>

                  {wasNotified && (
                    <button className="hidden shrink-0 items-center gap-1 rounded-lg bg-couro-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-couro-700 sm:inline-flex">
                      Confirmar
                      <ArrowRight className="h-3 w-3" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      <p className="mt-4 flex items-center justify-center gap-1.5 text-xs text-zinc-500">
        <Plus className="h-3 w-3" />
        Adicionar cliente manualmente à fila estará disponível em breve.
      </p>
    </AppShell>
  );
}
