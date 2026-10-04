'use client';

import { useEffect, useState } from 'react';
import { CalendarClock, Loader2 } from 'lucide-react';
import type { AdminAppointment } from '@/lib/booking-store';
import { getBookingStore, todayIso } from '@/lib/booking-store';
import { notifyError, notifyInfo, notifySuccess } from '@/lib/notify';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';

type Props = {
  appointment: AdminAppointment | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

export function AppointmentEditDialog({ appointment, open, onOpenChange }: Props) {
  const [dateIso, setDateIso] = useState('');
  const [time, setTime] = useState('');
  const [saving, setSaving] = useState(false);
  const maxDateIso = (() => {
    const date = new Date(`${todayIso()}T12:00:00Z`);
    date.setUTCDate(date.getUTCDate() + 6);
    return date.toISOString().slice(0, 10);
  })();

  useEffect(() => {
    if (!open || !appointment) return;
    setDateIso(appointment.dateIso);
    setTime(appointment.time);
  }, [appointment, open]);

  const save = async () => {
    if (!appointment || saving || !dateIso || !time) return;
    setSaving(true);
    try {
      const response = await fetch('/api/calendar/reschedule', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: appointment.id, dateIso, time }),
      });
      const result = await response.json().catch(() => null) as { error?: string; calendarSyncPending?: boolean; unchanged?: boolean } | null;
      if (!response.ok) throw new Error(result?.error || 'Não foi possível remarcar.');
      await getBookingStore().refreshAppointments();
      if (result?.calendarSyncPending) {
        notifyInfo('Agendamento remarcado', 'A atualização no Google Agenda ficou pendente. Confira a conexão do profissional.');
      } else if (result?.unchanged) {
        notifyInfo('Nenhuma alteração', 'A data e o horário continuam iguais.');
      } else {
        notifySuccess('Agendamento remarcado', `${appointment.client} — ${dateIso} às ${time}.`);
      }
      onOpenChange(false);
    } catch (error) {
      notifyError('Não foi possível remarcar', error instanceof Error ? error.message : 'Tente novamente.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(value) => { if (!saving) onOpenChange(value); }}>
      <DialogContent className="border-chumbo-700 bg-chumbo-900 text-white sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-white"><CalendarClock className="h-5 w-5 text-couro-400" /> Remarcar agendamento</DialogTitle>
          <DialogDescription className="text-zinc-400">
            Altere a data ou o horário de {appointment?.client}. O sistema confere expediente, bloqueios e conflitos antes de salvar.
          </DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="text-sm font-medium text-zinc-300">
            Nova data
            <input type="date" min={todayIso()} max={maxDateIso} value={dateIso} onChange={(event) => setDateIso(event.target.value)} className="mt-1.5 w-full rounded-lg border border-chumbo-700 bg-chumbo-800 px-3 py-2.5 text-white [color-scheme:dark]" />
          </label>
          <label className="text-sm font-medium text-zinc-300">
            Novo horário
            <input type="time" value={time} onChange={(event) => setTime(event.target.value)} className="mt-1.5 w-full rounded-lg border border-chumbo-700 bg-chumbo-800 px-3 py-2.5 text-white [color-scheme:dark]" />
          </label>
        </div>
        <DialogFooter>
          <button type="button" disabled={saving} onClick={() => onOpenChange(false)} className="rounded-lg border border-chumbo-700 px-4 py-2 text-sm text-zinc-300 hover:bg-chumbo-800 disabled:opacity-50">Voltar</button>
          <button type="button" disabled={saving || !dateIso || !time} onClick={() => void save()} className="inline-flex items-center justify-center gap-2 rounded-lg bg-couro-600 px-4 py-2 text-sm font-semibold text-white hover:bg-couro-500 disabled:opacity-50">
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}{saving ? 'Salvando…' : 'Salvar novo horário'}
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
