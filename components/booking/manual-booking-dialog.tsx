'use client';

import { useEffect, useState } from 'react';
import { Loader2, Check, CalendarDays, Clock, User, Phone, Scissors, CreditCard } from 'lucide-react';
import { cn } from '@/lib/utils';
import { notifySuccess, notifyError } from '@/lib/notify';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { getBarbers, subscribeBarbers } from '@/lib/barber-service';
import { getActiveServices, subscribeServices } from '@/lib/service-store';
import { getBookingStore, todayIso } from '@/lib/booking-store';
import type { Barber } from '@/lib/barber-types';
import type { Service } from '@/lib/services-data';
import type { BookingConfirmation } from '@/lib/booking-types';

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

const inputCls =
  'w-full rounded-lg border border-zinc-300 bg-white px-3 py-2.5 text-sm text-black placeholder:text-zinc-400 outline-none transition-colors focus:border-couro-500 focus:ring-1 focus:ring-couro-500';

const TIME_SLOTS = [
  '09:00', '09:30', '10:00', '10:30', '11:00', '11:30',
  '12:00', '12:30', '13:00', '13:30', '14:00', '14:30',
  '15:00', '15:30', '16:00', '16:30', '17:00', '17:30',
  '18:00', '18:30', '19:00', '19:30',
];

const PAYMENT_METHODS = [
  { id: 'pix', label: 'PIX' },
  { id: 'local', label: 'No Local' },
  { id: 'card', label: 'Cartão' },
];

export function ManualBookingDialog({ open, onOpenChange }: Props) {
  const [barbers, setBarbers] = useState<Barber[]>([]);
  const [services, setServices] = useState<Service[]>([]);

  const [clientName, setClientName] = useState('');
  const [clientPhone, setClientPhone] = useState('');
  const [barberId, setBarberId] = useState('');
  const [serviceId, setServiceId] = useState('');
  const [date, setDate] = useState(todayIso());
  const [time, setTime] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('pix');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const unsub1 = subscribeBarbers(() => setBarbers([...getBarbers()]));
    const unsub2 = subscribeServices(() => setServices([...getActiveServices()]));
    setBarbers([...getBarbers()]);
    setServices([...getActiveServices()]);
    return () => {
      unsub1();
      unsub2();
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    setClientName('');
    setClientPhone('');
    setBarberId('');
    setServiceId('');
    setDate(todayIso());
    setTime('');
    setPaymentMethod('pix');
  }, [open]);

  const activeBarbers = barbers.filter((b) => b.active);
  const selectedService = services.find((s) => s.id === serviceId);

  const canSubmit =
    clientName.trim() &&
    serviceId &&
    barberId &&
    date &&
    time &&
    !saving;

  const handleSubmit = async () => {
    if (!canSubmit) return;
    const barber = activeBarbers.find((b) => b.id === barberId);
    const service = selectedService;
    if (!barber || !service) return;

    setSaving(true);

    const confirmation: BookingConfirmation = {
      serviceId: service.id,
      serviceTitle: service.title,
      barberId: barber.id,
      barberName: barber.name,
      date,
      dateIso: date,
      time,
      price: service.price,
      deposit: 0,
      paymentMethod,
      confirmedAt: new Date().toISOString(),
    };

    try {
      await getBookingStore().addBooking(
        confirmation,
        clientName.trim(),
        false,
        clientPhone.trim(),
        0,
        0,
      );
      notifySuccess('Agendamento criado!', `${clientName.trim()} — ${service.title} às ${time}.`);
      onOpenChange(false);
    } catch {
      notifyError('Erro ao agendar', 'Não foi possível salvar. Tente novamente.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg border-chumbo-700 bg-chumbo-800 sm:rounded-2xl">
        <DialogHeader>
          <DialogTitle className="font-display text-xl font-800 text-white tracking-tight">
            Novo Agendamento
          </DialogTitle>
          <DialogDescription className="text-sm text-zinc-400">
            Crie um agendamento interno diretamente no painel.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Nome do Cliente" icon={User}>
              <input
                value={clientName}
                onChange={(e) => setClientName(e.target.value)}
                placeholder="Nome completo"
                className={inputCls}
              />
            </Field>
            <Field label="Telefone" icon={Phone}>
              <input
                value={clientPhone}
                onChange={(e) => setClientPhone(e.target.value)}
                placeholder="11 91234-5678"
                className={inputCls}
              />
            </Field>
          </div>

          <Field label="Profissional" icon={Scissors}>
            <select
              value={barberId}
              onChange={(e) => setBarberId(e.target.value)}
              className={inputCls}
            >
              <option value="">Selecione...</option>
              {activeBarbers.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name} — {b.specialty}
                </option>
              ))}
            </select>
          </Field>

          <Field label="Serviço" icon={Scissors}>
            <select
              value={serviceId}
              onChange={(e) => setServiceId(e.target.value)}
              className={inputCls}
            >
              <option value="">Selecione...</option>
              {services.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.title}{s.onlineBookingEnabled === false ? ' — somente interno' : ''} — R$ {s.price} ({s.durationMinutes}min)
                </option>
              ))}
            </select>
          </Field>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Data" icon={CalendarDays}>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                min={todayIso()}
                className={inputCls}
              />
            </Field>
            <Field label="Horário" icon={Clock}>
              <select
                value={time}
                onChange={(e) => setTime(e.target.value)}
                className={inputCls}
              >
                <option value="">Selecione...</option>
                {TIME_SLOTS.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </Field>
          </div>

          <Field label="Forma de Pagamento" icon={CreditCard}>
            <div className="flex gap-2">
              {PAYMENT_METHODS.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setPaymentMethod(m.id)}
                  className={cn(
                    'flex-1 rounded-lg py-2.5 text-sm font-semibold transition-colors',
                    paymentMethod === m.id
                      ? 'bg-couro-600 text-chumbo-950'
                      : 'border border-chumbo-700 bg-chumbo-900 text-zinc-400 hover:text-zinc-200',
                  )}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </Field>

          {selectedService?.onlineBookingEnabled === false && (
            <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
              Serviço interno: não aparece no link público, mas este agendamento manual pode ser criado normalmente.
            </p>
          )}
          {selectedService && (
            <div className="rounded-xl border border-chumbo-700 bg-chumbo-900 p-3 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-zinc-400">Valor do serviço</span>
                <span className="font-bold text-couro-300">R$ {selectedService.price}</span>
              </div>
            </div>
          )}
        </div>

        <div className="mt-5 flex gap-2">
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="flex-1 rounded-lg border border-chumbo-700 bg-chumbo-900 py-2.5 text-sm font-semibold text-zinc-300 transition-colors hover:bg-chumbo-700"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={() => void handleSubmit()}
            disabled={!canSubmit}
            className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-couro-600 py-2.5 text-sm font-bold text-chumbo-950 transition-colors hover:bg-couro-500 disabled:opacity-60"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
            Confirmar Agendamento
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function Field({
  label,
  icon: Icon,
  children,
}: {
  label: string;
  icon: typeof User;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-zinc-400">
        <Icon className="h-3.5 w-3.5" strokeWidth={1.75} />
        {label}
      </label>
      {children}
    </div>
  );
}
