'use client';

import { useEffect, useState } from 'react';
import { Plus, Trash2, Clock, MessageCircle } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import type { Barber, DaySchedule, WeekDayIndex, WorkBreak } from '@/lib/barber-types';
import { WEEKDAY_LABELS, WEEKDAY_ORDER, emptyDaySchedule } from '@/lib/barber-types';
import { REMINDER_LEAD_OPTIONS, describeReminderLead } from '@/lib/client-types';

const SLOT_PRESETS = [15, 20, 30, 45, 60];

type ScheduleDialogProps = {
  open: boolean;
  barber: Barber | null;
  onOpenChange: (open: boolean) => void;
  onSave: (
    schedule: Record<WeekDayIndex, DaySchedule>,
    slotMinutes: number,
    blocks: Barber['blocks'],
    reminderMinutes: number,
  ) => void;
};

export function ScheduleDialog({ open, barber, onOpenChange, onSave }: ScheduleDialogProps) {
  const [schedule, setSchedule] = useState<Record<WeekDayIndex, DaySchedule>>(emptySchedule());
  const [slotMinutes, setSlotMinutes] = useState(30);
  const [blocks, setBlocks] = useState<Barber['blocks']>([]);
  const [reminderMinutes, setReminderMinutes] = useState(0);
  const [blockDate, setBlockDate] = useState('');
  const [blockStart, setBlockStart] = useState('12:00');
  const [blockEnd, setBlockEnd] = useState('13:00');
  const [blockReason, setBlockReason] = useState('');

  useEffect(() => {
    if (!open || !barber) return;
    setSchedule(JSON.parse(JSON.stringify(barber.schedule)) as Record<WeekDayIndex, DaySchedule>);
    setSlotMinutes(barber.slotMinutes);
    setBlocks([...barber.blocks]);
    setReminderMinutes(barber.reminderMinutes ?? 0);
  }, [open, barber]);

  const updateDay = (wd: WeekDayIndex, patch: Partial<DaySchedule>) => {
    setSchedule((prev) => ({ ...prev, [wd]: { ...prev[wd], ...patch } }));
  };

  const addBreak = (wd: WeekDayIndex) => {
    const day = schedule[wd];
    const brk: WorkBreak = {
      id: `brk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      start: '12:00',
      end: '13:00',
      label: 'Almoço',
    };
    updateDay(wd, { breaks: [...day.breaks, brk] });
  };

  const updateBreak = (wd: WeekDayIndex, brkId: string, patch: Partial<WorkBreak>) => {
    const day = schedule[wd];
    updateDay(wd, {
      breaks: day.breaks.map((b) => (b.id === brkId ? { ...b, ...patch } : b)),
    });
  };

  const removeBreak = (wd: WeekDayIndex, brkId: string) => {
    const day = schedule[wd];
    updateDay(wd, { breaks: day.breaks.filter((b) => b.id !== brkId) });
  };

  const copyToWeekdays = (wd: WeekDayIndex) => {
    const source = schedule[wd];
    setSchedule((prev) => {
      const next = { ...prev };
      for (const d of WEEKDAY_ORDER) {
        if (d !== wd) {
          next[d] = { ...source, breaks: source.breaks.map((b) => ({ ...b })) };
        }
      }
      return next;
    });
  };

  const handleSave = () => {
    if (!barber) return;
    onSave(schedule, slotMinutes, blocks, reminderMinutes);
    onOpenChange(false);
  };

  const handleAddBlock = () => {
    if (!blockDate || !blockStart || !blockEnd || blockStart >= blockEnd) return;
    setBlocks((prev) => [
      ...prev,
      {
        id: `blk-draft-${Date.now()}`,
        dateIso: blockDate,
        start: blockStart,
        end: blockEnd,
        reason: blockReason.trim() || 'Bloqueio',
      },
    ]);
    setBlockReason('');
  };

  const sortedBlocks = [...blocks].sort(
    (a, b) => a.dateIso.localeCompare(b.dateIso) || a.start.localeCompare(b.start),
  );

  const todayIso = new Date().toISOString().split('T')[0];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto border-chumbo-700 bg-chumbo-800 sm:rounded-2xl">
        <DialogHeader>
          <DialogTitle className="font-display text-xl font-800 text-white tracking-tight">
            Agenda de {barber?.name ?? ''}
          </DialogTitle>
          <DialogDescription className="text-sm text-zinc-400">
            Jornada semanal, intervalos e duração padrão dos serviços.
          </DialogDescription>
        </DialogHeader>

        {/* Slot duration */}
        <div className="rounded-xl border border-chumbo-700 bg-chumbo-900 p-4">
          <p className="flex items-center gap-2 text-sm font-semibold text-zinc-200">
            <Clock className="h-4 w-4 text-couro-300" />
            Duração padrão dos serviços
          </p>
          <p className="mt-0.5 text-[11px] text-zinc-500">
            Define o espaçamento entre horários mostrados ao cliente.
          </p>
          <div className="mt-3 flex gap-2">
            {SLOT_PRESETS.map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setSlotMinutes(m)}
                className={`flex-1 rounded-lg py-2 text-xs font-bold tnum transition-colors ${
                  slotMinutes === m
                    ? 'bg-couro-600 text-chumbo-950'
                    : 'bg-chumbo-800 text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {m} min
              </button>
            ))}
          </div>
        </div>

        {/* Reminder lead time */}
        <div className="rounded-xl border border-chumbo-700 bg-chumbo-900 p-4">
          <p className="flex items-center gap-2 text-sm font-semibold text-zinc-200">
            <MessageCircle className="h-4 w-4 text-couro-300" />
            Lembrete WhatsApp — antecedência
          </p>
          <p className="mt-0.5 text-[11px] text-zinc-500">
            Padrão usado ao enviar o lembrete deste profissional aos clientes.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {REMINDER_LEAD_OPTIONS.map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setReminderMinutes(m)}
                className={`rounded-lg px-3 py-2 text-xs font-bold transition-colors ${
                  reminderMinutes === m
                    ? 'bg-couro-600 text-chumbo-950'
                    : 'bg-chumbo-800 text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {describeReminderLead(m)}
              </button>
            ))}
          </div>
        </div>

        {/* Weekly schedule */}
        <div className="space-y-2">
          {WEEKDAY_ORDER.map((wd) => {
            const day = schedule[wd];
            return (
              <div
                key={wd}
                className={`rounded-xl border p-3 transition-colors ${
                  day.weekday
                    ? 'border-chumbo-700 bg-chumbo-900'
                    : 'border-chumbo-800 bg-chumbo-900/40'
                }`}
              >
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => updateDay(wd, { weekday: !day.weekday })}
                    className={`w-24 rounded-lg py-1.5 text-xs font-bold transition-colors ${
                      day.weekday
                        ? 'bg-emerald-500/15 text-emerald-400'
                        : 'bg-chumbo-800 text-zinc-500'
                    }`}
                  >
                    {day.weekday ? 'Trabalha' : 'Folga'}
                  </button>
                  <span className="w-20 text-sm font-semibold text-zinc-200">
                    {WEEKDAY_LABELS[wd]}
                  </span>
                  {day.weekday && (
                    <>
                      <TimeInput value={day.start} onChange={(v) => updateDay(wd, { start: v })} />
                      <span className="text-xs text-zinc-500">até</span>
                      <TimeInput value={day.end} onChange={(v) => updateDay(wd, { end: v })} />
                      <button
                        type="button"
                        onClick={() => addBreak(wd)}
                        className="flex items-center gap-1 rounded-md bg-chumbo-800 px-2 py-1.5 text-[10px] font-semibold text-zinc-400 transition-colors hover:text-couro-300"
                      >
                        <Plus className="h-3 w-3" />
                        Intervalo
                      </button>
                      <button
                        type="button"
                        onClick={() => copyToWeekdays(wd)}
                        className="rounded-md bg-chumbo-800 px-2 py-1.5 text-[10px] font-semibold text-zinc-400 transition-colors hover:text-couro-300"
                      >
                        Copiar p/ todos
                      </button>
                    </>
                  )}
                </div>

                {day.weekday && day.breaks.length > 0 && (
                  <div className="mt-2 space-y-1.5 border-t border-chumbo-800 pt-2">
                    {day.breaks.map((brk) => (
                      <div key={brk.id} className="flex flex-wrap items-center gap-2">
                        <input
                          value={brk.label}
                          onChange={(e) => updateBreak(wd, brk.id, { label: e.target.value })}
                          placeholder="Almoço"
                          className="w-24 rounded-md border border-chumbo-700 bg-chumbo-950 px-2 py-1.5 text-xs text-zinc-200 outline-none focus:border-couro-500"
                        />
                        <TimeInput
                          small
                          value={brk.start}
                          onChange={(v) => updateBreak(wd, brk.id, { start: v })}
                        />
                        <span className="text-xs text-zinc-500">até</span>
                        <TimeInput
                          small
                          value={brk.end}
                          onChange={(v) => updateBreak(wd, brk.id, { end: v })}
                        />
                        <button
                          type="button"
                          onClick={() => removeBreak(wd, brk.id)}
                          className="text-zinc-600 transition-colors hover:text-red-400"
                          aria-label="Remover intervalo"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Manual blocks */}
        <div className="rounded-xl border border-couro-600/30 bg-couro-600/5 p-4">
          <p className="text-sm font-semibold text-couro-300">Bloqueios manuais</p>
          <p className="mt-0.5 text-[11px] text-zinc-500">
            Folgas, reuniões ou imprevistos em datas específicas. O horário fica
            imediatamente indisponível na tela do cliente.
          </p>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <input
              type="date"
              min={todayIso}
              value={blockDate}
              onChange={(e) => setBlockDate(e.target.value)}
              className="rounded-md border border-chumbo-700 bg-chumbo-950 px-2 py-1.5 text-xs text-zinc-200 outline-none focus:border-couro-500 [color-scheme:dark]"
            />
            <TimeInput small value={blockStart} onChange={setBlockStart} />
            <span className="text-xs text-zinc-500">até</span>
            <TimeInput small value={blockEnd} onChange={setBlockEnd} />
            <input
              value={blockReason}
              onChange={(e) => setBlockReason(e.target.value)}
              placeholder="Motivo (ex: reunião)"
              className="min-w-0 flex-1 rounded-md border border-chumbo-700 bg-chumbo-950 px-2 py-1.5 text-xs text-zinc-200 placeholder:text-zinc-600 outline-none focus:border-couro-500"
            />
            <button
              type="button"
              onClick={handleAddBlock}
              disabled={!blockDate || blockStart >= blockEnd}
              className="flex items-center gap-1 rounded-md bg-couro-600 px-2.5 py-1.5 text-xs font-bold text-chumbo-950 transition-colors hover:bg-couro-500 disabled:opacity-50"
            >
              <Plus className="h-3 w-3" />
              Bloquear
            </button>
          </div>

          {sortedBlocks.length > 0 && (
            <div className="mt-3 space-y-1.5">
              {sortedBlocks.map((blk) => (
                <div
                  key={blk.id}
                  className="flex items-center gap-2 rounded-lg bg-chumbo-900 px-3 py-2"
                >
                  <span className="text-xs font-semibold text-zinc-200 tnum">
                    {blk.dateIso.split('-').reverse().join('/')}
                  </span>
                  <span className="text-xs text-zinc-400 tnum">
                    {blk.start}–{blk.end}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-xs text-zinc-500">{blk.reason}</span>
                  <button
                    type="button"
                    onClick={() => setBlocks((prev) => prev.filter((b) => b.id !== blk.id))}
                    className="text-zinc-600 transition-colors hover:text-red-400"
                    aria-label="Remover bloqueio"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="flex-1 rounded-lg border border-chumbo-700 bg-chumbo-900 py-2.5 text-sm font-semibold text-zinc-300 transition-colors hover:bg-chumbo-700"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="flex-1 rounded-lg bg-couro-600 py-2.5 text-sm font-bold text-chumbo-950 transition-colors hover:bg-couro-500"
          >
            Salvar agenda
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function TimeInput({
  value,
  onChange,
  small,
}: {
  value: string;
  onChange: (v: string) => void;
  small?: boolean;
}) {
  return (
    <input
      type="time"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={`rounded-md border border-chumbo-700 bg-chumbo-950 px-2 text-xs text-zinc-200 outline-none focus:border-couro-500 [color-scheme:dark] ${
        small ? 'py-1.5' : 'py-2'
      }`}
    />
  );
}

function emptySchedule(): Record<WeekDayIndex, DaySchedule> {
  return {
    0: emptyDaySchedule(),
    1: emptyDaySchedule(),
    2: emptyDaySchedule(),
    3: emptyDaySchedule(),
    4: emptyDaySchedule(),
    5: emptyDaySchedule(),
    6: emptyDaySchedule(),
  };
}
