'use client';

import { useEffect, useState } from 'react';
import { CalendarOff, Loader2 } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { notifyError, notifySuccess } from '@/lib/notify';
import { todayIso } from '@/lib/booking-store';

type ProfessionalOption = { id: string; name: string };
type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  professionals: ProfessionalOption[];
};

export function ProfessionalBlockDialog({ open, onOpenChange, professionals }: Props) {
  const [professionalId, setProfessionalId] = useState('');
  const [dateIso, setDateIso] = useState(todayIso());
  const [start, setStart] = useState('12:00');
  const [end, setEnd] = useState('13:00');
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setProfessionalId(professionals[0]?.id ?? '');
    setDateIso(todayIso());
    setStart('12:00');
    setEnd('13:00');
    setReason('');
  }, [open, professionals]);

  const submit = async () => {
    if (!professionalId || !dateIso || !start || !end || start >= end || saving) return;
    setSaving(true);
    try {
      const response = await fetch('/api/calendar/professional-blocks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ professionalId, dateIso, start, end, reason }),
      });
      const result = await response.json().catch(() => null) as { error?: string } | null;
      if (!response.ok) throw new Error(result?.error || 'Não foi possível bloquear esse horário.');
      notifySuccess('Horário bloqueado', `${professionals.find((p) => p.id === professionalId)?.name ?? 'Profissional'} — ${dateIso}, ${start}–${end}.`);
      onOpenChange(false);
    } catch (error) {
      notifyError('Bloqueio não realizado', error instanceof Error ? error.message : 'Tente novamente.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(value) => { if (!saving) onOpenChange(value); }}>
      <DialogContent className="border-chumbo-700 bg-chumbo-900 text-white sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-white"><CalendarOff className="h-5 w-5 text-couro-400" /> Bloquear horário na agenda</DialogTitle>
          <DialogDescription className="text-zinc-400">
            O período deixa de aparecer como disponível para novos agendamentos. Bloqueios que conflitam com reservas ou eventos do Google são recusados.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <label className="block text-sm font-medium text-zinc-300">
            Profissional
            <select value={professionalId} onChange={(event) => setProfessionalId(event.target.value)} className="mt-1.5 w-full rounded-lg border border-chumbo-700 bg-chumbo-800 px-3 py-2.5 text-white" disabled={!professionals.length}>
              {professionals.map((professional) => <option key={professional.id} value={professional.id}>{professional.name}</option>)}
            </select>
          </label>
          <label className="block text-sm font-medium text-zinc-300">
            Data
            <input type="date" min={todayIso()} value={dateIso} onChange={(event) => setDateIso(event.target.value)} className="mt-1.5 w-full rounded-lg border border-chumbo-700 bg-chumbo-800 px-3 py-2.5 text-white [color-scheme:dark]" />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="text-sm font-medium text-zinc-300">Início<input type="time" value={start} onChange={(event) => setStart(event.target.value)} className="mt-1.5 w-full rounded-lg border border-chumbo-700 bg-chumbo-800 px-3 py-2.5 text-white [color-scheme:dark]" /></label>
            <label className="text-sm font-medium text-zinc-300">Fim<input type="time" value={end} onChange={(event) => setEnd(event.target.value)} className="mt-1.5 w-full rounded-lg border border-chumbo-700 bg-chumbo-800 px-3 py-2.5 text-white [color-scheme:dark]" /></label>
          </div>
          <label className="block text-sm font-medium text-zinc-300">
            Motivo <span className="font-normal text-zinc-500">(opcional)</span>
            <input maxLength={120} value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Almoço, compromisso, folga…" className="mt-1.5 w-full rounded-lg border border-chumbo-700 bg-chumbo-800 px-3 py-2.5 text-white placeholder:text-zinc-500" />
          </label>
        </div>
        <DialogFooter>
          <button type="button" disabled={saving} onClick={() => onOpenChange(false)} className="rounded-lg border border-chumbo-700 px-4 py-2 text-sm text-zinc-300 hover:bg-chumbo-800 disabled:opacity-50">Voltar</button>
          <button type="button" disabled={saving || !professionalId || !dateIso || start >= end} onClick={() => void submit()} className="inline-flex items-center justify-center gap-2 rounded-lg bg-couro-600 px-4 py-2 text-sm font-semibold text-white hover:bg-couro-500 disabled:opacity-50">
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}{saving ? 'Salvando…' : 'Bloquear período'}
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
