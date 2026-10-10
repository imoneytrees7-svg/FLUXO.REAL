'use client';

import { useState, useEffect } from 'react';
import { Check, MessageCircle } from 'lucide-react';
import { cn } from '@/lib/utils';
import { getBarberReminderMinutes } from '@/lib/barber-service';
import {
  buildAppointmentReminder,
  normalizePhoneDigits,
  whatsappDeepLink,
} from '@/lib/client-service';
import { getShopSettings, subscribeShopSettings } from '@/lib/settings-service';
import {
  REMINDER_LEAD_OPTIONS,
  describeReminderLead,
  type AppointmentReminderInput,
} from '@/lib/client-types';
import type { AdminAppointment } from '@/hooks/use-admin-dashboard';

const SHOP_NAME_FALLBACK = 'Barbearia Navalha';

function useShopName(): string {
  const [name, setName] = useState(getShopSettings().name);
  useEffect(() => subscribeShopSettings(() => setName(getShopSettings().name)), []);
  return name || SHOP_NAME_FALLBACK;
}

function openWhatsAppReminder(apt: AdminAppointment, reminderMinutes: number, shopName: string): void {
  const message = buildAppointmentReminder({
    clientName: apt.client,
    shopName,
    dateIso: apt.dateIso,
    time: apt.time,
    professional: apt.professional,
    reminderMinutes,
  });
  window.open(whatsappDeepLink(normalizePhoneDigits(apt.phone), message), '_blank', 'noopener');
}

type RecentAppointmentsProps = {
  appointments: AdminAppointment[];
};

const statusConfig: Record<
  AdminAppointment['status'] | 'em-andamento',
  { label: string; className: string }
> = {
  concluido: {
    label: 'Concluído',
    className: 'bg-emerald-500/15 text-emerald-300',
  },
  'em-andamento': {
    label: 'Em andamento',
    className: 'bg-couro-500/15 text-couro-300',
  },
  confirmado: {
    label: 'Confirmado',
    className: 'bg-couro-500/15 text-couro-300',
  },
  agendado: {
    label: 'Agendado',
    className: 'bg-sky-500/15 text-sky-300',
  },
  cancelado: {
    label: 'Cancelado',
    className: 'bg-red-500/15 text-red-300',
  },
};

export function RecentAppointments({ appointments }: RecentAppointmentsProps) {
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const shopName = useShopName();
  const display = appointments.slice(0, 6);

  return (
    <div className="rounded-2xl border border-chumbo-700 bg-chumbo-800 p-5 shadow-card animate-fade-in-up">
      <div className="mb-4 flex items-center justify-between">
        <div>
          <h3 className="font-display text-xl font-bold text-white">
            Próximos Clientes
          </h3>
          <p className="text-sm text-zinc-400">Agendamentos previstos para hoje</p>
        </div>
        <span className="rounded-md bg-chumbo-900 px-2 py-1 text-xs font-semibold text-couro-300 tnum">
          {display.length}
        </span>
      </div>

      <div className="space-y-1">
        {display.length === 0 && (
          <p className="py-6 text-center text-sm text-zinc-400">
            Nenhum agendamento próximo.
          </p>
        )}
        {display.map((apt) => {
          const status = statusConfig[apt.status] ?? statusConfig.agendado;
          const isOpen = menuFor === apt.id;
          return (
            <div
              key={apt.id}
              className="relative flex items-center gap-3 rounded-xl px-3 py-3 transition-colors hover:bg-chumbo-700/60"
            >
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-chumbo-900 text-sm font-semibold text-couro-300">
                {apt.client
                  .split(' ')
                  .map((n) => n[0])
                  .slice(0, 2)
                  .join('')}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-zinc-100">
                  {apt.client}
                  {apt.isVip && (
                    <span className="ml-1.5 inline-flex items-center rounded bg-couro-500/15 px-1 py-0.5 text-[9px] font-bold text-couro-300 align-middle">
                      VIP
                    </span>
                  )}
                </p>
                <p className="truncate text-xs text-zinc-400">
                  {apt.service} • {apt.professional}
                </p>
                <p className="mt-1 text-xs font-medium text-couro-300 sm:hidden">{apt.time} · R$ {apt.price}</p>
              </div>
              <div className="hidden flex-col items-end sm:flex">
                <span className="text-sm font-medium text-zinc-100 tnum">
                  R$ {apt.price}
                </span>
                <span className="text-xs text-zinc-400 tnum">{apt.time}</span>
              </div>
              <span
                className={cn(
                  'shrink-0 rounded-md px-2 py-1 text-xs font-medium',
                  status.className
                )}
              >
                {status.label}
              </span>

              <div className="relative shrink-0">
                <button
                  onClick={() => setMenuFor(isOpen ? null : apt.id)}
                  title="Enviar lembrete por WhatsApp"
                  className={cn(
                    'flex h-11 w-11 items-center justify-center rounded-xl border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-couro-300 focus-visible:ring-offset-2 focus-visible:ring-offset-chumbo-800',
                    isOpen
                      ? 'border-couro-500 bg-couro-600/10 text-couro-300'
                      : 'border-emerald-500/40 text-emerald-500 hover:bg-emerald-50',
                  )}
                >
                  <MessageCircle className="h-4 w-4" />
                </button>

                {isOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-40"
                      onClick={() => setMenuFor(null)}
                      aria-hidden
                    />
                    <div className="absolute right-0 top-10 z-50 w-48 overflow-hidden rounded-xl border border-chumbo-700 bg-chumbo-900 py-1 shadow-xl">
                      <p className="px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wide text-zinc-500">
                        Enviar lembrete
                      </p>
                      {REMINDER_LEAD_OPTIONS.map((m) => {
                        const isDefault =
                          getBarberReminderMinutes(apt.professionalId) === m;
                        return (
                          <button
                            key={m}
                            onClick={() => {
                              openWhatsAppReminder(apt, m, shopName);
                              setMenuFor(null);
                            }}
                            className="flex w-full items-center justify-between px-3 py-2 text-left text-xs font-medium text-zinc-200 transition-colors hover:bg-chumbo-800"
                          >
                            <span>{describeReminderLead(m)}</span>
                            {isDefault && (
                              <span className="flex items-center gap-1 text-[10px] font-bold text-couro-300">
                                <Check className="h-3 w-3" />
                                padrão
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
