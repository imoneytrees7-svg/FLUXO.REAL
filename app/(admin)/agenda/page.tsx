'use client';

import { AppShell } from '@/components/layout/app-shell';
import { useAdminDashboard, type AdminAppointment } from '@/hooks/use-admin-dashboard';
import { getBookingStore } from '@/lib/booking-store';
import { Scissors, User, Calendar as CalendarIcon, ChevronLeft, ChevronRight, Plus, Crown, Check, Share2, MessageCircle, X, CalendarOff, Pencil } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { cn } from '@/lib/utils';
import { EmptyState } from '@/components/ui/empty-state';
import { ListRowSkeleton } from '@/components/ui/skeletons';
import { notifySuccess, notifyError } from '@/lib/notify';
import { getShopSettings, subscribeShopSettings } from '@/lib/settings-service';
import { getBarbers, subscribeBarbers } from '@/lib/barber-service';
import { ManualBookingDialog } from '@/components/booking/manual-booking-dialog';
import { todayIso } from '@/lib/booking-store';
import { bookingWhatsAppUrl } from '@/lib/booking-whatsapp-web';
import { ManualWhatsAppDialog } from '@/components/booking/manual-whatsapp-dialog';
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { useAuth } from '@/hooks/use-auth';
import { AppointmentEditDialog } from '@/components/agenda/appointment-edit-dialog';
import { ProfessionalBlockDialog } from '@/components/agenda/professional-block-dialog';

const statusConfig: Record<AdminAppointment['status'], { label: string; className: string }> = {
  agendado: { label: 'Agendado', className: 'bg-blue-50 text-blue-600' },
  confirmado: { label: 'Confirmado', className: 'bg-couro-600/10 text-couro-700' },
  concluido: { label: 'Concluído', className: 'bg-emerald-50 text-emerald-600' },
  cancelado: { label: 'Cancelado', className: 'bg-red-50 text-red-600' },
};

function moveDate(dateIso: string, days: number): string {
  const date = new Date(`${dateIso}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function dateLabel(dateIso: string): string {
  if (dateIso === todayIso()) return 'Hoje';
  if (dateIso === moveDate(todayIso(), 1)) return 'Amanhã';
  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric',
  }).format(new Date(`${dateIso}T12:00:00Z`));
}

export default function AgendaPage() {
  const { appointments, loading } = useAdminDashboard();
  const { user } = useAuth();
  const [filter, setFilter] = useState('all');
  const [selectedDate, setSelectedDate] = useState<string | null>(() => todayIso());
  const [copied, setCopied] = useState(false);
  const [shop, setShop] = useState(getShopSettings());
  const [barberVersion, setBarberVersion] = useState(0);
  const [bookingOpen, setBookingOpen] = useState(false);
  const [manualWhatsAppOpen, setManualWhatsAppOpen] = useState(false);
  const [bookingToCancel, setBookingToCancel] = useState<AdminAppointment | null>(null);
  const [bookingToEdit, setBookingToEdit] = useState<AdminAppointment | null>(null);
  const [blockDialogOpen, setBlockDialogOpen] = useState(false);
  const [canceling, setCanceling] = useState(false);

  useEffect(() => subscribeShopSettings(() => setShop(getShopSettings())), []);
  useEffect(() => subscribeBarbers(() => setBarberVersion((v) => v + 1)), []);

  void barberVersion;
  const barberFilters = useMemo(() => {
    const active = getBarbers().filter((b) => b.active);
    return [{ id: 'all', name: 'Todos' }, ...active.map((b) => ({ id: b.id, name: b.name }))];
  }, [barberVersion]);

  const blockableProfessionals = useMemo(() => getBarbers().filter((barber) =>
    barber.active && (user?.role !== 'staff' || barber.email?.toLowerCase() === user.email.toLowerCase()),
  ).map(({ id, name }) => ({ id, name })), [barberVersion, user?.email, user?.role]);

  const copyPublicLink = async () => {
    const url = typeof window === 'undefined'
      ? `/agendar/${shop.slug}`
      : `${window.location.origin}/agendar/${shop.slug}`;
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      const input = document.createElement('input');
      input.value = url;
      document.body.appendChild(input);
      input.select();
      document.execCommand('copy');
      document.body.removeChild(input);
    }
    setCopied(true);
    notifySuccess('Link copiado!', 'Compartilhe com seus clientes.');
    setTimeout(() => setCopied(false), 2000);
  };

  const completeAppointment = async (id: string) => {
    try {
      await getBookingStore().updateStatus(id, 'concluido');
      notifySuccess('Agendamento concluído!', 'O serviço foi validado e entra no faturamento.');
    } catch {
      notifyError('Erro ao concluir agendamento', 'Tente novamente em instantes.');
    }
  };

  const cancelAppointment = async () => {
    if (!bookingToCancel || canceling) return;
    setCanceling(true);
    try {
      await getBookingStore().updateStatus(bookingToCancel.id, 'cancelado');
      setBookingToCancel(null);
      notifySuccess('Horário cancelado', 'O horário foi liberado. Avise o cliente sobre o cancelamento.');
    } catch (cause) {
      notifyError('Erro ao cancelar agendamento', cause instanceof Error ? cause.message : 'Tente novamente em instantes.');
    } finally {
      setCanceling(false);
    }
  };

  const filtered = appointments.filter((a) =>
    (filter === 'all' || a.professionalId === filter) &&
    (selectedDate === null || a.dateIso === selectedDate),
  );

  const sorted = [...filtered].sort((a, b) =>
    (selectedDate === null ? b.dateIso.localeCompare(a.dateIso) : 0) || a.time.localeCompare(b.time),
  );
  const confirmedCount = sorted.filter((a) => a.status === 'confirmado').length;

  return (
    <AppShell>
      <div className="mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-sm text-zinc-400 mb-1">
            <CalendarIcon className="h-4 w-4" strokeWidth={1.75} />
            <span>Tempo real — sincronizado</span>
          </div>
          <h1 className="font-display text-3xl font-800 text-white tracking-tight">
            Agenda
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Consulte os agendamentos de qualquer data.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
        {blockableProfessionals.length > 0 && (
          <button type="button" onClick={() => setBlockDialogOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-chumbo-600 px-4 py-2.5 text-sm font-semibold text-zinc-200 hover:bg-chumbo-800">
            <CalendarOff className="h-4 w-4" /> Bloquear horário
          </button>
        )}
        <button type="button" onClick={() => setManualWhatsAppOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-600 px-4 py-2.5 text-sm font-semibold text-emerald-400 hover:bg-emerald-600/10">
          <MessageCircle className="h-4 w-4" /> Enviar mensagem manual
        </button>
        <button
          onClick={() => setBookingOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-couro-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-couro-700 shrink-0"
        >
          <Plus className="h-4 w-4" strokeWidth={2} />
          Novo Agendamento
        </button>
        </div>
      </div>

      <div className="mb-5 flex items-center justify-between rounded-xl border border-chumbo-700 bg-chumbo-800 px-4 py-3">
        <button type="button" aria-label="Dia anterior" onClick={() => setSelectedDate(moveDate(selectedDate ?? todayIso(), -1))} className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 hover:bg-chumbo-700 hover:text-white transition-colors">
          <ChevronLeft className="h-5 w-5" />
        </button>
        <div className="text-center">
          <p className="font-display text-lg font-700 text-white">{selectedDate ? dateLabel(selectedDate) : 'Todos os agendamentos'}</p>
          <p className="text-xs text-zinc-500">
            {sorted.length} agendamentos • {confirmedCount} confirmados
          </p>
        </div>
        <button type="button" aria-label="Próximo dia" onClick={() => setSelectedDate(moveDate(selectedDate ?? todayIso(), 1))} className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 hover:bg-chumbo-700 hover:text-white transition-colors">
          <ChevronRight className="h-5 w-5" />
        </button>
      </div>

      <div className="mb-5 flex flex-wrap items-center gap-2">
        <label htmlFor="agenda-date" className="text-sm text-zinc-400">Escolha uma data:</label>
        <input id="agenda-date" type="date" value={selectedDate ?? ''} onChange={(event) => setSelectedDate(event.target.value || null)} className="rounded-lg border border-chumbo-700 bg-chumbo-800 px-3 py-2 text-sm text-white [color-scheme:dark]" />
        <button type="button" onClick={() => setSelectedDate(todayIso())} className="rounded-lg border border-chumbo-700 px-3 py-2 text-sm text-zinc-300">Hoje</button>
        <button type="button" onClick={() => setSelectedDate(null)} className={cn('rounded-lg border px-3 py-2 text-sm', selectedDate === null ? 'border-couro-600 bg-couro-600 text-white' : 'border-chumbo-700 text-zinc-300')}>Todas as datas</button>
      </div>

      {!shop.whatsapp && (
        <p className="mb-5 rounded-xl border border-couro-600/40 bg-chumbo-800 px-4 py-3 text-sm text-zinc-300">
          Para enviar mensagens pelo WhatsApp, o responsável deve informar o número da barbearia em Configurações → WhatsApp.
        </p>
      )}

      <div className="mb-5 flex items-center gap-2 overflow-x-auto scrollbar-chumbo pb-1">
        {barberFilters.map((b) => (
          <button
            key={b.id}
            onClick={() => setFilter(b.id)}
            className={cn(
              'shrink-0 rounded-lg px-4 py-2 text-sm font-medium transition-colors',
              filter === b.id
                ? 'bg-couro-600 text-white'
                : 'border border-chumbo-700 bg-chumbo-800 text-zinc-400 hover:text-zinc-200'
            )}
          >
            {b.name}
          </button>
        ))}
      </div>

      <div className="rounded-2xl bg-white p-4 sm:p-6 shadow-card animate-fade-in-up">
        <div className="space-y-1">
          {loading ? (
            <ListRowSkeleton count={5} />
          ) : sorted.length === 0 ? (
            appointments.length === 0 ? (
              <EmptyState
                icon={CalendarIcon}
                title={selectedDate ? `Nenhum agendamento para ${dateLabel(selectedDate).toLowerCase()}.` : 'Nenhum agendamento encontrado.'}
                description="Compartilhe seu link público para receber agendamentos!"
                action={
                  <button
                    onClick={() => void copyPublicLink()}
                    className="inline-flex items-center gap-2 rounded-lg bg-couro-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-couro-500"
                  >
                    {copied ? <Check className="h-4 w-4" /> : <Share2 className="h-4 w-4" />}
                    {copied ? 'Link copiado!' : 'Copiar Link da Barbearia'}
                  </button>
                }
              />
            ) : (
              <p className="py-8 text-center text-sm text-zinc-400">
                Nenhum agendamento para este filtro.
              </p>
            )
          ) : null}
          {sorted.map((apt) => {
            const status = statusConfig[apt.status];
            const ownBooking = user?.role === 'owner' || (user?.role === 'staff' &&
              getBarbers().some((barber) => barber.id === apt.professionalId && barber.email?.toLowerCase() === user.email.toLowerCase()));
            const whatsappUrl = apt.status === 'agendado' || apt.status === 'confirmado'
              ? bookingWhatsAppUrl(apt, shop)
              : null;
            return (
              <div
                key={apt.id}
                className="flex flex-wrap items-center gap-3 sm:gap-4 rounded-lg px-3 py-3 transition-colors hover:bg-zinc-50"
              >
                <div className="flex flex-col items-center justify-center w-14 shrink-0">
                  <span className="font-display text-base font-700 text-chumbo-900 tnum">
                    {apt.time}
                  </span>
                </div>
                <div className="h-10 w-px bg-zinc-200 shrink-0" />
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-chumbo-900 text-couro-300">
                  <User className="h-5 w-5" strokeWidth={1.75} />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-chumbo-900">
                    {apt.client}
                    {apt.isVip && (
                      <span className="ml-1.5 inline-flex items-center gap-0.5 rounded bg-couro-600/10 px-1 py-0.5 text-[9px] font-bold text-couro-700 align-middle">
                        <Crown className="h-2 w-2" />
                        VIP
                      </span>
                    )}
                  </p>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-zinc-500">
                    {selectedDate === null && <span>{new Date(`${apt.dateIso}T12:00:00Z`).toLocaleDateString('pt-BR', { timeZone: 'UTC' })}</span>}
                    <span className="flex items-center gap-1">
                      <Scissors className="h-3 w-3" /> {apt.service}
                    </span>
                    <span className="hidden sm:flex items-center gap-1">
                      <User className="h-3 w-3" /> {apt.professional}
                    </span>
                  </div>
                </div>
                <span className="hidden sm:inline text-sm font-medium text-chumbo-900 tnum shrink-0">
                  R$ {apt.price}
                </span>
                <span
                  className={cn(
                    'shrink-0 rounded-md px-2 py-1 text-xs font-medium',
                    status.className
                  )}
                >
                  {status.label}
                </span>
                {whatsappUrl && (
                  <a href={whatsappUrl} target="_blank" rel="noopener noreferrer"
                    className="shrink-0 inline-flex items-center gap-1.5 rounded-lg border border-emerald-600 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-50"
                    aria-label={`Enviar mensagem pelo WhatsApp para ${apt.client}`}
                    title="Abre a conversa para você confirmar o envio"
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Enviar WhatsApp</span>
                  </a>
                )}
                {ownBooking && apt.status !== 'concluido' && apt.status !== 'cancelado' && (
                  <div className="flex shrink-0 flex-wrap gap-2">
                    <button type="button" onClick={() => setBookingToEdit(apt)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-couro-600/50 px-3 py-1.5 text-xs font-semibold text-couro-700 hover:bg-couro-50"
                      aria-label={`Remarcar agendamento de ${apt.client}`}>
                      <Pencil className="h-3.5 w-3.5" /> Remarcar
                    </button>
                    <button type="button" onClick={() => setBookingToCancel(apt)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-red-300 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50"
                      aria-label={`Cancelar agendamento de ${apt.client}`}>
                      <X className="h-3.5 w-3.5" /> Cancelar
                    </button>
                    <button type="button" onClick={() => void completeAppointment(apt.id)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-couro-600 px-3 py-1.5 text-xs font-bold text-white transition-colors hover:bg-couro-700"
                      title="Validar que o pagamento foi recebido no local">
                      <Check className="h-3.5 w-3.5" strokeWidth={2.5} /> Concluir
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <ManualBookingDialog open={bookingOpen} onOpenChange={setBookingOpen} />
      <AppointmentEditDialog appointment={bookingToEdit} open={bookingToEdit !== null} onOpenChange={(open) => { if (!open) setBookingToEdit(null); }} />
      <ProfessionalBlockDialog open={blockDialogOpen} onOpenChange={setBlockDialogOpen} professionals={blockableProfessionals} />
      <ManualWhatsAppDialog open={manualWhatsAppOpen} onClose={() => setManualWhatsAppOpen(false)} shop={shop} />
      <AlertDialog open={bookingToCancel !== null} onOpenChange={(open) => { if (!open && !canceling) setBookingToCancel(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Cancelar este agendamento?</AlertDialogTitle>
            <AlertDialogDescription>
              O horário de {bookingToCancel?.client} em {bookingToCancel?.dateIso ? dateLabel(bookingToCancel.dateIso) : ''} às {bookingToCancel?.time} ficará disponível novamente.
              O evento será removido do Google Agenda se estiver sincronizado. Avise o cliente, pois esta ação não envia uma mensagem automaticamente.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={canceling}>Voltar</AlertDialogCancel>
            <button type="button" disabled={canceling} onClick={() => void cancelAppointment()}
              className="rounded-md bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50">
              {canceling ? 'Cancelando...' : 'Confirmar cancelamento'}
            </button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AppShell>
  );
}
