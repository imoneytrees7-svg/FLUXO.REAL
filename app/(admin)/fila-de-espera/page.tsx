'use client';

import { AppShell } from '@/components/layout/app-shell';
import { useEffect, useState, useMemo } from 'react';
import {
  Users,
  Clock,
  TrendingUp,
  Check,
  X,
  Bell,
  Crown,
  Plus,
  CreditCard,
  Loader2,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { notifySuccess, notifyError } from '@/lib/notify';
import {
  getWaitlist,
  subscribeWaitlist,
  notifyEntry,
  confirmPayment,
  cancelEntry,
  addToWaitlist,
  type WaitlistEntry,
  type WaitlistStatus,
} from '@/lib/waitlist-service';
import type { PaymentMethod } from '@/lib/financial-transactions-service';
import { getActiveServices } from '@/lib/service-store';
import { getBarbers, subscribeBarbers } from '@/lib/barber-service';
import { getBookingStore } from '@/lib/booking-store';

const statusConfig: Record<WaitlistStatus, { label: string; className: string }> = {
  na_fila: { label: 'Na Fila', className: 'bg-blue-50 text-blue-600' },
  notificado: { label: 'Notificado', className: 'bg-amber-50 text-amber-600' },
  concluido: { label: 'Concluído', className: 'bg-emerald-50 text-emerald-600' },
  cancelado: { label: 'Cancelado', className: 'bg-red-50 text-red-600' },
};

const paymentLabels: Record<PaymentMethod, string> = {
  pix: 'PIX',
  cartao: 'Cartão',
  dinheiro: 'Dinheiro',
  local: 'No Local',
};

export default function FilaDeEsperaPage() {
  const [entries, setEntries] = useState<WaitlistEntry[]>([]);
  const [barberVersion, setBarberVersion] = useState(0);
  const [showAddForm, setShowAddForm] = useState(false);
  const [paymentEntry, setPaymentEntry] = useState<WaitlistEntry | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const unsub = subscribeWaitlist(() => setEntries([...getWaitlist()]));
    setEntries([...getWaitlist()]);
    return unsub;
  }, []);

  useEffect(() => subscribeBarbers(() => setBarberVersion((v) => v + 1)), []);

  const store = getBookingStore();
  const [, setStoreVersion] = useState(0);
  useEffect(() => {
    const unsub = store.subscribe(() => setStoreVersion((v) => v + 1));
    return unsub;
  }, [store]);

  const activeBarbers = useMemo(() => {
    void barberVersion;
    return getBarbers().filter((b) => b.active);
  }, [barberVersion]);

  const services = useMemo(() => getActiveServices(), []);

  const todayBookings = store.getAppointments().filter(
    (a) =>
      a.dateIso === todayIso() &&
      (a.status === 'agendado' || a.status === 'confirmado'),
  );

  const todayIso = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };

  const sortedEntries = [...entries].sort((a, b) => a.position - b.position);
  const activeQueue = sortedEntries.filter(
    (e) => e.status === 'na_fila' || e.status === 'notificado',
  );
  const completedToday = sortedEntries.filter(
    (e) => e.status === 'concluido' && isToday(e.createdAt),
  );

  const inQueue = activeQueue.length + todayBookings.length;
  const confirmedCount = completedToday.length;
  const conversion = inQueue > 0 ? Math.round((confirmedCount / inQueue) * 100) : 0;

  const handleNotify = async (entry: WaitlistEntry) => {
    await notifyEntry(entry.id);
    notifySuccess('Cliente notificado', `${entry.clientName} foi avisado.`);
  };

  const handleConfirmPayment = async (method: PaymentMethod) => {
    if (!paymentEntry) return;
    setBusy(true);
    const ok = await confirmPayment(paymentEntry.id, method);
    setBusy(false);
    setPaymentEntry(null);
    if (ok) {
      notifySuccess(
        'Pagamento confirmado!',
        `${paymentEntry.clientName} — R$ ${paymentEntry.amount.toFixed(2)} via ${paymentLabels[method]}.`,
      );
    } else {
      notifyError('Erro ao confirmar', 'Tente novamente.');
    }
  };

  const handleCancel = async (entry: WaitlistEntry) => {
    await cancelEntry(entry.id);
    notifySuccess('Cliente removido', `${entry.clientName} foi cancelado da fila.`);
  };

  return (
    <AppShell>
      <div className="mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-sm text-zinc-400 mb-1">
            <Users className="h-4 w-4" strokeWidth={1.75} />
            <span>Fila de atendimento do dia</span>
          </div>
          <h1 className="font-display text-3xl font-800 text-white tracking-tight">
            Fila de Espera
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Gerencie clientes walk-in e confirme pagamentos no balcão.
          </p>
        </div>
        <button
          onClick={() => setShowAddForm(true)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-couro-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-couro-700 shrink-0"
        >
          <Plus className="h-4 w-4" strokeWidth={2} />
          Adicionar Cliente
        </button>
      </div>

      <div className="mb-6 grid grid-cols-3 gap-3">
        <StatCard
          icon={Users}
          label="Na Fila Hoje"
          value={String(inQueue)}
        />
        <StatCard
          icon={Clock}
          label="Próximo Horário"
          value={activeQueue[0]?.createdAt ? formatTime(activeQueue[0].createdAt) : '--'}
        />
        <StatCard
          icon={TrendingUp}
          label="Confirmados %"
          value={`${conversion}%`}
        />
      </div>

      <div className="rounded-2xl bg-white p-4 sm:p-6 shadow-card animate-fade-in-up">
        <div className="space-y-1">
          {sortedEntries.length === 0 && todayBookings.length === 0 ? (
            <div className="py-10 text-center">
              <Users className="mx-auto mb-3 h-10 w-10 text-zinc-300" strokeWidth={1.5} />
              <p className="text-sm text-zinc-400">Nenhum cliente na fila hoje.</p>
              <p className="mt-1 text-xs text-zinc-400">
                Adicione clientes walk-in ou aguarde os agendamentos chegarem.
              </p>
            </div>
          ) : null}

          {sortedEntries.map((entry) => {
            const status = statusConfig[entry.status];
            return (
              <div
                key={entry.id}
                className="flex items-center gap-3 sm:gap-4 rounded-lg px-3 py-3 transition-colors hover:bg-zinc-50"
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-chumbo-900 text-couro-300 font-bold text-sm">
                  {entry.position}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-chumbo-900">
                    {entry.clientName}
                  </p>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-zinc-500">
                    <span>{entry.serviceTitle}</span>
                    {entry.professionalName && (
                      <span className="hidden sm:inline">• {entry.professionalName}</span>
                    )}
                    {entry.amount > 0 && (
                      <span className="font-medium text-chumbo-900">R$ {entry.amount.toFixed(2)}</span>
                    )}
                  </div>
                </div>
                <span className={cn('shrink-0 rounded-md px-2 py-1 text-xs font-medium', status.className)}>
                  {status.label}
                </span>
                {entry.status === 'na_fila' && (
                  <button
                    onClick={() => void handleNotify(entry)}
                    className="shrink-0 inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-bold text-zinc-600 transition-colors hover:bg-zinc-50"
                  >
                    <Bell className="h-3.5 w-3.5" strokeWidth={2} />
                    Notificar
                  </button>
                )}
                {entry.status === 'notificado' && (
                  <button
                    onClick={() => setPaymentEntry(entry)}
                    className="shrink-0 inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white transition-colors hover:bg-emerald-700"
                  >
                    <CreditCard className="h-3.5 w-3.5" strokeWidth={2} />
                    Confirmar Pagamento
                  </button>
                )}
                {(entry.status === 'na_fila' || entry.status === 'notificado') && (
                  <button
                    onClick={() => void handleCancel(entry)}
                    className="shrink-0 inline-flex items-center gap-1.5 rounded-lg border border-red-200 px-3 py-1.5 text-xs font-bold text-red-600 transition-colors hover:bg-red-50"
                  >
                    <X className="h-3.5 w-3.5" strokeWidth={2} />
                  </button>
                )}
                {entry.status === 'concluido' && entry.paymentMethod && (
                  <span className="shrink-0 text-xs font-medium text-emerald-600">
                    {paymentLabels[entry.paymentMethod]}
                  </span>
                )}
              </div>
            );
          })}

          {todayBookings.length > 0 && (
            <>
              <div className="my-3 border-t border-zinc-100" />
              <p className="px-3 py-1 text-xs font-semibold uppercase tracking-wide text-zinc-400">
                Agendamentos de hoje
              </p>
              {todayBookings
                .sort((a, b) => a.time.localeCompare(b.time))
                .map((apt) => (
                  <div
                    key={apt.id}
                    className="flex items-center gap-3 sm:gap-4 rounded-lg px-3 py-3 bg-blue-50/30"
                  >
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-blue-100 text-blue-600 font-bold text-sm">
                      <Clock className="h-4 w-4" strokeWidth={1.75} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-chumbo-900">
                        {apt.client}
                        {apt.isVip && (
                          <span className="ml-1.5 inline-flex items-center gap-0.5 rounded bg-couro-600/10 px-1 py-0.5 text-[9px] font-bold text-couro-700">
                            <Crown className="h-2 w-2" />
                            VIP
                          </span>
                        )}
                      </p>
                      <div className="flex flex-wrap items-center gap-x-2 text-xs text-zinc-500">
                        <span className="font-medium text-chumbo-900">{apt.time}</span>
                        <span>{apt.service}</span>
                        <span>• {apt.professional}</span>
                      </div>
                    </div>
                    <span className="shrink-0 rounded-md bg-blue-50 px-2 py-1 text-xs font-medium text-blue-600">
                      Agendado
                    </span>
                  </div>
                ))}
            </>
          )}
        </div>
      </div>

      {showAddForm && (
        <AddClientDialog
          services={services}
          barbers={activeBarbers}
          onClose={() => setShowAddForm(false)}
          onAdd={async (data) => {
            const entry = await addToWaitlist(data);
            setShowAddForm(false);
            if (entry) {
              notifySuccess('Cliente adicionado', `${data.clientName} entrou na fila.`);
            } else {
              notifyError('Erro', 'Não foi possível adicionar o cliente.');
            }
          }}
        />
      )}

      {paymentEntry && (
        <PaymentMethodDialog
          entry={paymentEntry}
          busy={busy}
          onSelect={handleConfirmPayment}
          onClose={() => setPaymentEntry(null)}
        />
      )}
    </AppShell>
  );
}

function isToday(iso: string): boolean {
  const d = new Date(iso);
  const today = new Date();
  return (
    d.getDate() === today.getDate() &&
    d.getMonth() === today.getMonth() &&
    d.getFullYear() === today.getFullYear()
  );
}

function formatTime(iso: string): string {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function StatCard({ icon: Icon, label, value }: { icon: typeof Users; label: string; value: string }) {
  return (
    <div className="rounded-xl border border-chumbo-700 bg-chumbo-800 p-4">
      <div className="mb-2 flex h-8 w-8 items-center justify-center rounded-lg bg-chumbo-900">
        <Icon className="h-4 w-4 text-couro-400" strokeWidth={1.75} />
      </div>
      <p className="font-display text-2xl font-800 text-white tnum">{value}</p>
      <p className="text-xs text-zinc-500">{label}</p>
    </div>
  );
}

function AddClientDialog({
  services,
  barbers,
  onClose,
  onAdd,
}: {
  services: { id: string; title: string; price: number }[];
  barbers: { id: string; name: string }[];
  onClose: () => void;
  onAdd: (data: {
    clientName: string;
    clientPhone: string;
    serviceTitle: string;
    professionalName?: string;
    amount?: number;
    notes?: string;
  }) => Promise<void>;
}) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [serviceId, setServiceId] = useState('');
  const [barberId, setBarberId] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const selectedService = services.find((s) => s.id === serviceId);

  const handleSubmit = async () => {
    if (!name.trim()) return;
    setSaving(true);
    await onAdd({
      clientName: name.trim(),
      clientPhone: phone.trim(),
      serviceTitle: selectedService?.title ?? 'Serviço avulso',
      professionalName: barbers.find((b) => b.id === barberId)?.name,
      amount: selectedService?.price ?? 0,
      notes: notes.trim(),
    });
    setSaving(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={onClose}>
      <div
        className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="mb-4 font-display text-xl font-700 text-chumbo-900">Adicionar à Fila</h2>
        <div className="space-y-3">
          <div>
            <label className="mb-1 block text-sm font-medium text-zinc-700">Nome do cliente</label>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Nome completo"
              className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2.5 text-sm text-black placeholder:text-zinc-400 outline-none focus:border-couro-500 focus:ring-1 focus:ring-couro-500"
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-zinc-700">Telefone (opcional)</label>
            <input
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="11 91234-5678"
              className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2.5 text-sm text-black placeholder:text-zinc-400 outline-none focus:border-couro-500 focus:ring-1 focus:ring-couro-500"
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-zinc-700">Serviço</label>
            <select
              value={serviceId}
              onChange={(e) => setServiceId(e.target.value)}
              className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2.5 text-sm text-black outline-none focus:border-couro-500 focus:ring-1 focus:ring-couro-500"
            >
              <option value="">Serviço avulso</option>
              {services.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.title} — R$ {s.price}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-zinc-700">Profissional (opcional)</label>
            <select
              value={barberId}
              onChange={(e) => setBarberId(e.target.value)}
              className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2.5 text-sm text-black outline-none focus:border-couro-500 focus:ring-1 focus:ring-couro-500"
            >
              <option value="">Sem preferência</option>
              {barbers.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-zinc-700">Observações / Horário de chegada</label>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={2}
              placeholder="Ex: chegou às 14h, prefere atendimento rápido..."
              className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2.5 text-sm text-black placeholder:text-zinc-400 outline-none focus:border-couro-500 focus:ring-1 focus:ring-couro-500 resize-none"
            />
          </div>
        </div>
        <div className="mt-5 flex gap-3">
          <button
            onClick={onClose}
            className="flex-1 rounded-lg border border-zinc-200 py-2.5 text-sm font-semibold text-zinc-600 transition-colors hover:bg-zinc-50"
          >
            Cancelar
          </button>
          <button
            onClick={() => void handleSubmit()}
            disabled={saving || !name.trim()}
            className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-couro-600 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-couro-700 disabled:opacity-60"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
            Adicionar
          </button>
        </div>
      </div>
    </div>
  );
}

function PaymentMethodDialog({
  entry,
  busy,
  onSelect,
  onClose,
}: {
  entry: WaitlistEntry;
  busy: boolean;
  onSelect: (method: PaymentMethod) => void;
  onClose: () => void;
}) {
  const methods: { id: PaymentMethod; label: string; icon: typeof CreditCard }[] = [
    { id: 'pix', label: 'PIX', icon: CreditCard },
    { id: 'cartao', label: 'Cartão', icon: CreditCard },
    { id: 'dinheiro', label: 'Dinheiro', icon: CreditCard },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={onClose}>
      <div
        className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="mb-1 font-display text-xl font-700 text-chumbo-900">Confirmar Pagamento</h2>
        <p className="mb-4 text-sm text-zinc-500">
          {entry.clientName} — {entry.serviceTitle} — R$ {entry.amount.toFixed(2)}
        </p>
        <p className="mb-3 text-sm font-medium text-zinc-700">Forma de pagamento</p>
        <div className="space-y-2">
          {methods.map((m) => (
            <button
              key={m.id}
              onClick={() => onSelect(m.id)}
              disabled={busy}
              className="flex w-full items-center gap-3 rounded-xl border border-zinc-200 px-4 py-3 text-sm font-semibold text-chumbo-900 transition-colors hover:border-couro-500 hover:bg-couro-50 disabled:opacity-60"
            >
              <m.icon className="h-5 w-5 text-couro-600" strokeWidth={1.75} />
              {m.label}
            </button>
          ))}
        </div>
        <button
          onClick={onClose}
          className="mt-4 w-full rounded-lg border border-zinc-200 py-2.5 text-sm font-semibold text-zinc-600 transition-colors hover:bg-zinc-50"
        >
          Voltar
        </button>
      </div>
    </div>
  );
}
