'use client';

import { OwnerGate } from '@/components/auth/owner-gate';
import { useCallback, useEffect, useState } from 'react';
import { AppShell } from '@/components/layout/app-shell';
import {
  UserPlus,
  Users,
  CalendarClock,
  Lock,
  Unlock,
  Mail,
  Pencil,
  CalendarOff,
  Clock,
} from 'lucide-react';
import {
  BarberFormDialog,
  newBarberDraft,
  type BarberFormValues,
} from '@/components/professionals/barber-form-dialog';
import { ScheduleDialog } from '@/components/professionals/schedule-dialog';
import {
  getBarbers,
  subscribeBarbers,
  upsertBarber,
  setBarberActive,
  setBarberSchedule,
  setBarberReminderMinutes,
  addManualBlock,
  removeManualBlock,
} from '@/lib/barber-service';
import type { Barber, DaySchedule, WeekDayIndex } from '@/lib/barber-types';
import { defaultWeekSchedule, WEEKDAY_LABELS } from '@/lib/barber-types';
import { EmptyState } from '@/components/ui/empty-state';
import { notifySuccess, notifyError } from '@/lib/notify';
import { ListRowSkeleton } from '@/components/ui/skeletons';
import { cn } from '@/lib/utils';

type FormTarget = { mode: 'new' } | { mode: 'edit'; barber: Barber };
type ScheduleTarget = Barber | null;

export default function ProfessionalsPage() {
  const [barbers, setBarbers] = useState<Barber[]>([]);
  const [loading, setLoading] = useState(true);
  const [formTarget, setFormTarget] = useState<FormTarget | null>(null);
  const [scheduleTarget, setScheduleTarget] = useState<ScheduleTarget>(null);

  useEffect(() => {
    const unsubscribe = subscribeBarbers(() => {
      setBarbers([...getBarbers()]);
      setLoading(false);
    });
    setBarbers([...getBarbers()]);
    const t = setTimeout(() => setLoading(false), 2500);
    return () => {
      unsubscribe();
      clearTimeout(t);
    };
  }, []);

  const handleSaveForm = useCallback(async (values: BarberFormValues) => {
    const existing = getBarbers().find((b) => b.id === values.id);
    const isEdit = Boolean(values.id) && getBarbers().some((b) => b.id === values.id);
    try { await upsertBarber({
      id: values.id,
      name: values.name,
      initials: existing?.initials ?? '',
      specialty: values.specialty,
      onlyFixedClients: values.onlyFixedClients,
      photoUrl: values.photoUrl,
      email: values.email,
      active: values.active,
      slotMinutes: existing?.slotMinutes ?? 30,
      schedule: existing?.schedule ?? defaultWeekSchedule(),
      blocks: existing?.blocks ?? [],
    }); } catch (error) {
      notifyError('Não foi possível salvar o profissional.', error instanceof Error ? error.message : 'Verifique seu plano.');
      throw error;
    }
    notifySuccess(
      isEdit ? 'Profissional atualizado!' : 'Barbeiro adicionado!',
      `${values.name.split(' ')[0]} já está ${isEdit ? 'no' : 'na'} equipe.`,
    );
  }, []);

  const handleSaveSchedule = useCallback(
    (
      target: Barber,
      schedule: Record<WeekDayIndex, DaySchedule>,
      slotMinutes: number,
      blocks: Barber['blocks'],
      reminderMinutes: number,
    ) => {
      setBarberSchedule(target.id, schedule, slotMinutes);
      setBarberReminderMinutes(target.id, reminderMinutes);
      for (const blk of target.blocks) {
        if (!blocks.some((b) => b.id === blk.id)) removeManualBlock(target.id, blk.id);
      }
      for (const blk of blocks) {
        if (!target.blocks.some((b) => b.id === blk.id)) {
          const { id: _dropped, ...rest } = blk;
          void _dropped;
          addManualBlock(target.id, rest);
        }
      }
    },
    [],
  );

  return (
    <OwnerGate>
    <AppShell>
      {/* Header */}
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="mb-1 flex items-center gap-2 text-sm text-zinc-400">
            <Users className="h-4 w-4" strokeWidth={1.75} />
            <span>Equipe & Jornadas</span>
          </div>
          <h1 className="font-display text-3xl font-800 text-white tracking-tight">
            Profissionais
          </h1>
          <p className="mt-1 text-sm text-zinc-400 max-w-lg">
            Cadastre barbeiros, defina a modalidade da agenda e monte a jornada
            semanal com intervalos e bloqueios manuais.
          </p>
        </div>
        <button
          onClick={() => setFormTarget({ mode: 'new' })}
          className="flex items-center gap-2 rounded-xl bg-couro-600 px-4 py-3 text-sm font-bold text-chumbo-950 transition-colors hover:bg-couro-500"
        >
          <UserPlus className="h-4 w-4" strokeWidth={2} />
          Novo Profissional
        </button>
      </div>

      {/* Cards */}
      {loading ? (
        <div className="rounded-2xl bg-white p-5 shadow-card">
          <ListRowSkeleton count={3} />
        </div>
      ) : barbers.length === 0 ? (
        <EmptyState
          icon={Users}
          title="Nenhum profissional cadastrado."
          description="Adicione barbeiros para distribuir os agendamentos e definir as jornadas de trabalho."
          action={
            <button
              onClick={() => setFormTarget({ mode: 'new' })}
              className="inline-flex items-center gap-2 rounded-lg bg-couro-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-couro-500"
            >
              <UserPlus className="h-4 w-4" strokeWidth={2.5} />
              Adicionar Barbeiro
            </button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 xl:grid-cols-3">
          {barbers.map((barber) => (
            <BarberCard
              key={barber.id}
              barber={barber}
              onEdit={() => setFormTarget({ mode: 'edit', barber })}
              onOpenSchedule={() => setScheduleTarget(barber)}
              onToggleActive={async () => {
                const wasActive = barber.active;
                try { await setBarberActive(barber.id, !wasActive); } catch (error) {
                  notifyError('Não foi possível alterar o profissional.', error instanceof Error ? error.message : 'Verifique seu plano.');
                  return;
                }
                notifySuccess(
                  wasActive ? 'Profissional desativado.' : 'Profissional ativado!',
                  wasActive
                    ? `${barber.name} não recebe novos agendamentos.`
                    : `${barber.name} está disponível para agendamento.`,
                );
              }}
            />
          ))}
        </div>
      )}

      <BarberFormDialog
        open={formTarget !== null}
        barber={formTarget?.mode === 'edit' ? formTarget.barber : null}
        onOpenChange={(open) => {
          if (!open) setFormTarget(null);
        }}
        onSave={handleSaveForm}
      />

      <ScheduleDialog
        open={scheduleTarget !== null}
        barber={scheduleTarget}
        onOpenChange={(open) => {
          if (!open) setScheduleTarget(null);
        }}
        onSave={(schedule, slotMinutes, blocks, reminderMinutes) => {
          if (scheduleTarget) handleSaveSchedule(scheduleTarget, schedule, slotMinutes, blocks, reminderMinutes);
        }}
      />
    </AppShell>
    </OwnerGate>
  );
}

function BarberCard({
  barber,
  onEdit,
  onOpenSchedule,
  onToggleActive,
}: {
  barber: Barber;
  onEdit: () => void;
  onOpenSchedule: () => void;
  onToggleActive: () => void;
}) {
  const [copied, setCopied] = useState(false);

  const workDays = WEEKDAY_ORDER_KEYS.filter((wd) => barber.schedule[wd].weekday);
  const scheduleSummary =
    workDays.length === 0
      ? 'Sem jornada definida'
      : `${workDays.map((wd) => WEEKDAY_LABELS[wd].slice(0, 3)).join(', ')} • ${barber.schedule[workDays[0]].start}–${barber.schedule[workDays[0]].end}`;

  const handleCopyEmail = async () => {
    if (!barber.email) return;
    try {
      await navigator.clipboard.writeText(barber.email);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* noop */
    }
  };

  return (
    <div
      className={cn(
        'rounded-2xl border bg-chumbo-900 p-5 transition-all duration-300 animate-fade-in-up',
        barber.active ? 'border-chumbo-700' : 'border-chumbo-800 opacity-70',
      )}
    >
      <div className="flex items-start gap-3">
        {barber.photoUrl ? (
          <img
            src={barber.photoUrl}
            alt={barber.name}
            className={cn(
              'h-14 w-14 shrink-0 rounded-full object-cover',
              !barber.active && 'grayscale',
            )}
          />
        ) : (
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-chumbo-800 font-display text-sm font-800 text-couro-300">
            {barber.initials}
          </div>
        )}

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h3 className="truncate font-display text-base font-700 text-white">
              {barber.name || 'Sem nome'}
            </h3>
            <span
              className={cn(
                'rounded-md px-2 py-0.5 text-[10px] font-semibold',
                barber.active
                  ? 'bg-emerald-500/15 text-emerald-400'
                  : 'bg-zinc-500/15 text-zinc-400',
              )}
            >
              {barber.active ? 'Ativo' : 'Inativo'}
            </span>
          </div>
          <p className="truncate text-xs text-zinc-500">{barber.specialty}</p>
          {barber.email && (
            <button
              onClick={handleCopyEmail}
              className="mt-1 flex max-w-full items-center gap-1 text-[11px] text-zinc-500 transition-colors hover:text-couro-300"
              title={copied ? 'Copiado!' : barber.email}
            >
              <Mail className="h-3 w-3 shrink-0" />
              <span className="truncate">{barber.email}</span>
            </button>
          )}
        </div>
      </div>

      {/* Mode badge */}
      <div className="mt-4 flex items-center justify-between rounded-xl border border-chumbo-700 bg-chumbo-950 px-3 py-2.5">
        <div className="flex items-center gap-2">
          {barber.onlyFixedClients ? (
            <Lock className="h-4 w-4 text-couro-300" strokeWidth={1.75} />
          ) : (
            <Unlock className="h-4 w-4 text-zinc-500" strokeWidth={1.75} />
          )}
          <span className="text-xs font-semibold text-zinc-200">
            {barber.onlyFixedClients ? 'Agenda Trancada (VIP)' : 'Agenda Aberta'}
          </span>
        </div>
        <button
          onClick={onToggleActive}
          className={cn(
            'relative h-6 w-11 shrink-0 overflow-hidden rounded-full p-0.5 transition-colors duration-200',
            barber.active ? 'bg-emerald-600' : 'bg-chumbo-700',
          )}
          aria-label={barber.active ? 'Desativar profissional' : 'Ativar profissional'}
        >
          <span
            className={cn(
              'block h-5 w-5 rounded-full bg-white shadow-sm transition-transform duration-200',
              barber.active ? 'translate-x-[20px]' : 'translate-x-0',
            )}
          />
        </button>
      </div>

      {/* Schedule summary */}
      <div className="mt-3 flex items-center gap-2 rounded-xl border border-chumbo-700 bg-chumbo-950 px-3 py-2.5">
        <CalendarClock className="h-4 w-4 shrink-0 text-couro-300" strokeWidth={1.75} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs font-medium text-zinc-300">{scheduleSummary}</p>
          <p className="text-[10px] text-zinc-500">
            Slots de {barber.slotMinutes} min
            {barber.blocks.length > 0 && ` • ${barber.blocks.length} bloqueio(s) manual(is)`}
          </p>
        </div>
      </div>

      {/* Actions */}
      <div className="mt-4 flex gap-2">
        <button
          onClick={onOpenSchedule}
          className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-chumbo-700 bg-chumbo-800 py-2.5 text-sm font-semibold text-zinc-200 transition-colors hover:bg-chumbo-700"
        >
          <CalendarOff className="h-4 w-4" />
          Agenda & Bloqueios
        </button>
        <button
          onClick={onEdit}
          className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-couro-600/15 py-2.5 text-sm font-semibold text-couro-300 transition-colors hover:bg-couro-600/25"
        >
          <Pencil className="h-4 w-4" />
          Editar
        </button>
      </div>
    </div>
  );
}

const WEEKDAY_ORDER_KEYS = [1, 2, 3, 4, 5, 6, 0] as const;
