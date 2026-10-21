'use client';

import { useState, useMemo, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { generateDaySlots } from '@/lib/booking-data';
import { getPublicActiveServices, subscribeServices } from '@/lib/service-store';
import type { BookingStep, PastAppointment, BookingBarber } from '@/lib/booking-types';
import { trackGoogleAnalyticsEvent } from '@/components/analytics/google-analytics';
import type { Service } from '@/lib/services-data';
import type { Barber } from '@/lib/barber-types';
import { confirmBooking } from '@/lib/booking-payment-service';
import { getBookingStore } from '@/lib/booking-store';
import { bindFixedClient, isSlotBlocked } from '@/lib/booking-service';
import { resolveCommissionForService } from '@/lib/financial-service';
import { useSlotAvailability } from '@/hooks/use-booking-routing';
import { supabase } from '@/lib/supabase';
import { defaultShopSettings } from '@/lib/settings-types';
import type { PublicShop } from '@/lib/public-booking-data';
import type { ShopSettings } from '@/lib/settings-types';
import { getShopSettings, subscribeShopSettings } from '@/lib/settings-service';
import { shade, readableOn, hexToRgba } from '@/lib/color';
import { notifySuccess, notifyError } from '@/lib/notify';
import { cn } from '@/lib/utils';
import {
  Scissors,
  Clock,
  ChevronRight,
  ChevronLeft,
  Check,
  Calendar,
  User,
  ArrowRight,
  CreditCard,
  Lock,
  Sparkles,
  LogOut,
  History,
  CircleDollarSign,
  Crown,
  Globe,
  Loader2,
  PartyPopper,
  MapPin,
  MessageCircle,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { normalizePhoneDigits } from '@/lib/client-service';

function configuredDeposit(price: number, settings: Pick<ShopSettings, 'depositEnabled' | 'depositType' | 'depositValue'>): number {
  if (!settings.depositEnabled || settings.depositValue <= 0) return 0;
  const amount = settings.depositType === 'percent' ? price * settings.depositValue / 100 : settings.depositValue;
  return Math.min(price, Math.round(amount * 100) / 100);
}

function formatMoney(value: number): string {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value);
}

type ClientBookingFlowProps = {
  shopName: string;
  shopTagline: string;
  publicShopId?: string;
  publicShop?: PublicShop;
  publicBarbers?: Barber[];
  isVipAccess: boolean;
  vipAccessToken?: string;
  preselectedBarber: BookingBarber | null;
  visibleBarbers: BookingBarber[];
  lockedBarbers: BookingBarber[];
  onLogout?: () => void;
  // When provided, overrides the auth-gated service store (used on the
  // public booking page where there is no admin session).
  publicServices?: Service[];
};

// Inline style hooking the shop's primary color into the CSS variables consumed
// by the utility classes below (dark = darker shade for hovers).
function useBrandVars(publicShop?: PublicShop) {
  const [adminSettings, setSettings] = useState(defaultShopSettings);
  useEffect(() => {
    if (publicShop) return;
    setSettings(getShopSettings());
    return subscribeShopSettings(() => setSettings(getShopSettings()));
  }, [publicShop]);
  const settings = publicShop ? { ...defaultShopSettings(), ...publicShop,
    address: publicShop.address ?? '',
    mapUrl: publicShop.address ? `https://maps.google.com/?q=${encodeURIComponent(publicShop.address)}` : '',
  } : adminSettings;
  const primary = settings.primaryColor;
  const onPrimary = readableOn(primary);
  return {
    settings,
    style: {
      '--brand': primary,
      '--brand-dark': shade(primary, -12),
      '--brand-light': shade(primary, 25),
      '--brand-on': onPrimary,
      '--brand-soft': hexToRgba(primary, 0.1),
      '--brand-soft-strong': hexToRgba(primary, 0.3),
    } as React.CSSProperties,
  };
}

const MOCK_USER_ID = 'user-001';

const historyStatusConfig: Record<
  PastAppointment['status'],
  { label: string; className: string }
> = {
  concluido: { label: 'Concluído', className: 'bg-emerald-500/15 text-emerald-400' },
  cancelado: { label: 'Cancelado', className: 'bg-red-500/15 text-red-400' },
  agendado: { label: 'Agendado', className: 'brand-soft-bg brand-text' },
};

const steps: { id: BookingStep; label: string; icon: LucideIcon }[] = [
  { id: 'service', label: 'Serviço', icon: Scissors },
  { id: 'datetime', label: 'Horário', icon: Clock },
  { id: 'summary', label: 'Resumo', icon: CreditCard },
];

export function ClientBookingFlow({
  shopName,
  shopTagline,
  publicShopId,
  publicShop,
  publicBarbers,
  isVipAccess,
  vipAccessToken,
  preselectedBarber,
  visibleBarbers,
  lockedBarbers,
  onLogout,
  publicServices,
}: ClientBookingFlowProps) {
  const router = useRouter();
  const [storeServices, setStoreServices] = useState(() => publicServices ?? getPublicActiveServices());

  useEffect(() => {
    if (publicServices !== undefined) return;
    const unsubscribe = subscribeServices(() => setStoreServices(getPublicActiveServices()));
    setStoreServices(getPublicActiveServices());
    return unsubscribe;
  }, [publicServices]);

  // Use public services when provided (public booking page), otherwise the
  // admin service store (authenticated backoffice preview).
  const services = publicServices ?? storeServices;

  const [step, setStep] = useState<BookingStep>('service');
  const [selectedServiceIdx, setSelectedServiceIdx] = useState<number | null>(null);
  const [selectedBarberId, setSelectedBarberId] = useState<string | null>(
    preselectedBarber?.id ?? null,
  );
  useEffect(() => {
    if (preselectedBarber?.id) setSelectedBarberId(preselectedBarber.id);
  }, [preselectedBarber?.id]);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [selectedTime, setSelectedTime] = useState<string | null>(null);
  const [showHistory, setShowHistory] = useState(false);
  const [pastAppointments, setPastAppointments] = useState<PastAppointment[]>([]);
  useEffect(() => {
    let disposed = false;
    let generation = 0;
    const refresh = async () => {
      const current = ++generation;
      setPastAppointments([]);
      setShowHistory(false);
      if (!publicShopId) return;
      try {
        const response = await fetch(`/api/booking/history?shopId=${encodeURIComponent(publicShopId)}`, { cache: 'no-store' });
        const result = response.ok ? await response.json() : null;
        if (!disposed && current === generation) setPastAppointments(result?.appointments ?? []);
      } catch { /* History remains hidden when identity or data cannot be verified. */ }
    };
    void refresh();
    const { data } = supabase.auth.onAuthStateChange(() => {
      setPastAppointments([]);
      setShowHistory(false);
      generation++;
      setTimeout(() => { if (!disposed) void refresh(); }, 0);
    });
    return () => { disposed = true; generation++; data.subscription.unsubscribe(); };
  }, [publicShopId]);
  const [clientName, setClientName] = useState('');
  const [clientPhone, setClientPhone] = useState('');
  const [contactError, setContactError] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [confirmedDeposit, setConfirmedDeposit] = useState(0);
  const [depositWasRequested, setDepositWasRequested] = useState(false);
  const brand = useBrandVars(publicShop);
  const settings = brand.settings;

  const selectedService = selectedServiceIdx !== null ? services[selectedServiceIdx] : null;
  const selectedBarber = visibleBarbers.find((b) => b.id === selectedBarberId) ?? null;

  const daySlotsResult = useSlotAvailability(
    useMemo(() => generateDaySlots(), []),
    selectedBarber?.id ?? preselectedBarber?.id ?? null,
    publicShopId,
    publicBarbers,
    selectedService?.durationMinutes ?? 30,
    vipAccessToken,
  );
  const daySlots = daySlotsResult.daySlots;
  const currentStepIdx = steps.findIndex((s) => s.id === step);
  const isBarberLocked = isVipAccess && preselectedBarber !== null;

  const handleNext = () => {
    if (step === 'service') setStep('datetime');
    else if (step === 'datetime') setStep('summary');
  };

  const handleBack = () => {
    if (step === 'datetime') setStep('service');
    else if (step === 'summary') setStep('datetime');
  };

  const handleConfirm = async () => {
    if (!selectedService) return;

    if (!clientName.trim()) {
      setContactError('Informe seu nome para concluir o agendamento.');
      return;
    }
    const digitsPhone = clientPhone.replace(/\D/g, '');
    if (digitsPhone.length < 10 || digitsPhone.length > 11) {
      setContactError('Informe um telefone válido com DDD (ex: 11 91234-5678).');
      return;
    }

    setContactError('');
    setConfirming(true);

    try {
      const selectedDay = daySlots.find((d) => d.date === selectedDate);
      const dateIso = selectedDay?.dateIso ?? '';

      const barberId = selectedBarber?.id ?? preselectedBarber?.id ?? null;
      if (barberId && !publicShopId) {
        const blocked = await isSlotBlocked(barberId, dateIso, selectedTime ?? '');
        if (blocked) {
          setContactError('Este horário acabou de ser reservado. Escolha outro.');
          setConfirming(false);
          return;
        }
      }

      const confirmationData = {
        serviceId: selectedService.id,
        serviceTitle: selectedService.title,
        barberId,
        barberName: selectedBarber?.name ?? preselectedBarber?.name ?? 'Sem preferência',
        date: selectedDate ?? '',
        dateIso,
        time: selectedTime ?? '',
        price: selectedService.price,
        deposit: configuredDeposit(selectedService.price, settings),
        paymentMethod: 'local',
      };

      if (publicShopId) {
        const response = await fetch('/api/booking/confirm', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            shopId: publicShopId,
            serviceId: selectedService.id,
            professionalId: barberId,
            dateIso,
            time: selectedTime,
            clientName: clientName.trim(),
            clientPhone: clientPhone.trim(),
            isVip: isVipAccess,
            accessToken: vipAccessToken,
          }),
        });
        if (!response.ok) {
          const result = await response.json().catch(() => null);
          throw new Error(result?.error || 'Não foi possível concluir o agendamento.');
        }
        const result = await response.json() as { depositEnabled?: boolean; depositAmount?: number };
        setDepositWasRequested(result.depositEnabled === true && Number(result.depositAmount) > 0);
        setConfirmedDeposit(Number.isFinite(result.depositAmount) ? Number(result.depositAmount) : 0);
      } else {
        const commission = resolveCommissionForService(selectedService.id);
        const confirmation = confirmBooking(confirmationData);
        await getBookingStore().addBooking(
          confirmation,
          clientName.trim(),
          isVipAccess,
          clientPhone.trim(),
          commission?.pct ?? 0,
          commission ? commission.amount(selectedService.price) : 0,
        );
        const mockDeposit = configuredDeposit(selectedService.price, settings);
        setDepositWasRequested(mockDeposit > 0);
        setConfirmedDeposit(mockDeposit);
      }

      if (!publicShopId && isVipAccess && preselectedBarber) {
        bindFixedClient(MOCK_USER_ID, preselectedBarber.id);
      }

      setConfirming(false);
      setConfirmed(true);
      if (publicShopId) trackGoogleAnalyticsEvent('booking_confirmed');
      notifySuccess(
        'Agendamento realizado com sucesso!',
        `Esperamos você em ${dateIso.split('-').reverse().join('/')} às ${selectedTime}.`,
      );
    } catch (error) {
      setContactError(error instanceof Error ? error.message : 'Não foi possível concluir o agendamento.');
      setConfirming(false);
      notifyError('Erro no agendamento', error instanceof Error ? error.message : 'Não foi possível concluir.');
    }
  };

  if (confirmed) {
    const whatsappDigits = normalizePhoneDigits(settings.whatsapp);
    const depositMessage = [
      `Olá! Acabei de agendar na ${shopName} e gostaria de receber o link para pagar o sinal.`,
      `Cliente: ${clientName.trim()}`,
      `Serviço: ${selectedService?.title ?? ''}`,
      `Profissional: ${selectedBarber?.name ?? preselectedBarber?.name ?? 'Sem preferência'}`,
      `Data: ${selectedDate ?? ''} às ${selectedTime ?? ''}`,
      `Sinal: ${formatMoney(confirmedDeposit)}`,
    ].join('\n');
    const depositRequestUrl = /^55[1-9]\d{9,10}$/.test(whatsappDigits)
      ? `https://wa.me/${whatsappDigits}?text=${encodeURIComponent(depositMessage)}`
      : null;
    return (
      <div className="min-h-screen bg-chumbo-950 flex items-center justify-center px-4" style={brand.style}>
        <style>{`
          .brand-surface { background-color: var(--brand) !important; color: var(--brand-on) !important; }
          .brand-surface:hover { background-color: var(--brand-dark) !important; }
        .brand-hover-text:hover { color: var(--brand-light) !important; }
        .brand-border-on-hover:hover { border-color: var(--brand) !important; color: var(--brand-light) !important; }
        .group:hover .brand-text-on-parent-hover { color: var(--brand-light) !important; }
        `}</style>
        <div className="w-full max-w-md text-center animate-fade-in-up">
          <div className="mx-auto mb-5 flex h-20 w-20 items-center justify-center rounded-full bg-emerald-500/15">
            <PartyPopper className="h-10 w-10 text-emerald-400" strokeWidth={1.5} />
          </div>
          <h1 className="font-display text-2xl font-800 text-white tracking-tight">
            Agendamento Confirmado!
          </h1>
          <p className="mt-2 text-sm text-zinc-400">
            Seu horário está reservado. Se precisar alterar ou cancelar, fale diretamente com a empresa.
          </p>
          <div className="mt-6 rounded-2xl border border-chumbo-700 bg-chumbo-900 p-5 text-left">
            <div className="space-y-2.5">
              <div className="flex justify-between text-sm">
                <span className="text-zinc-500">Serviço</span>
                <span className="font-semibold text-zinc-100">{selectedService?.title}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-zinc-500">Profissional</span>
                <span className="font-semibold text-zinc-100">
                  {selectedBarber?.name ?? preselectedBarber?.name ?? 'Sem preferência'}
                </span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-zinc-500">Data</span>
                <span className="font-semibold text-zinc-100">{selectedDate}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-zinc-500">Horário</span>
                <span className="font-semibold text-zinc-100">{selectedTime}</span>
              </div>
              <div className="flex justify-between text-sm border-t border-chumbo-700 pt-2.5">
                <span className="text-zinc-500">Pagamento</span>
                <span className="font-bold text-emerald-400">
                  {depositWasRequested ? `Sinal pendente: ${formatMoney(confirmedDeposit)}` : 'No local, no dia do atendimento'}
                </span>
              </div>
              {depositWasRequested && (
                <div className="mt-4 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4">
                  <p className="text-sm font-semibold text-amber-300">Solicite o link para pagar o sinal</p>
                  <p className="mt-1 text-xs leading-5 text-amber-100/80">
                    O sinal de {formatMoney(confirmedDeposit)} foi definido pela empresa. Ele ainda não foi pago nem cobrado automaticamente; o restante é pago no estabelecimento.
                  </p>
                  {depositRequestUrl ? (
                    <a href={depositRequestUrl} target="_blank" rel="noopener noreferrer"
                      className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-3 text-sm font-bold text-white hover:bg-emerald-500">
                      <MessageCircle className="h-4 w-4" /> Pedir link de pagamento pelo WhatsApp
                    </a>
                  ) : (
                    <p className="mt-3 text-xs text-amber-100/80">Peça o link diretamente ao estabelecimento. O WhatsApp de contato ainda não está configurado.</p>
                  )}
                </div>
              )}
            </div>
          </div>
          {onLogout && (
            <button
              onClick={onLogout}
              className="mt-6 w-full rounded-xl brand-surface py-3.5 text-sm font-bold transition-colors"
            >
              Voltar ao início
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-chumbo-950" style={brand.style}>
      <style>{`
        .brand-surface { background-color: var(--brand) !important; color: var(--brand-on) !important; }
        .brand-surface:hover { background-color: var(--brand-dark) !important; }
        .brand-border { border-color: var(--brand) !important; }
        .brand-text { color: var(--brand-light) !important; }
        .brand-ring { box-shadow: 0 0 0 2px var(--brand-soft-strong); }
        .brand-soft-bg { background-color: var(--brand-soft) !important; }
      `}</style>
      {/* Top bar */}
      <header className="sticky top-0 z-30 border-b border-chumbo-700 bg-chumbo-950/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-2xl items-center justify-between px-4 py-3">
          <div className="flex items-center gap-2.5">
            {settings.logoUrl ? (
              <img src={settings.logoUrl} alt={shopName} className="h-9 w-9 rounded-lg object-cover" />
            ) : (
              <div className="brand-surface flex h-9 w-9 items-center justify-center rounded-lg">
                <Scissors className="h-5 w-5" strokeWidth={2} />
              </div>
            )}
            <div className="flex flex-col leading-tight">
              <span className="font-display text-base font-800 text-white tracking-tight">
                {shopName}
              </span>
              <span className="text-[11px] text-zinc-500">{shopTagline}</span>
            </div>
          </div>
          {onLogout && (
            <button
              onClick={onLogout}
              className="flex h-9 w-9 items-center justify-center rounded-lg text-zinc-400 transition-colors hover:bg-chumbo-800 hover:text-white"
              aria-label="Sair"
            >
              <LogOut className="h-5 w-5" strokeWidth={1.75} />
            </button>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-2xl px-4 py-6">
        {/* Shop banner */}
        {settings.bannerUrl && (
          <div className="mb-5 overflow-hidden rounded-2xl border border-chumbo-700 animate-fade-in-up">
            <img src={settings.bannerUrl} alt={shopName} className="h-32 w-full object-cover sm:h-40" />
          </div>
        )}

        {/* Access type banner */}
        {isVipAccess ? (
          <div className="mb-5 flex items-center gap-3 rounded-xl border brand-border brand-soft-bg px-4 py-3 animate-fade-in-up">
            <Crown className="h-5 w-5 shrink-0 brand-text" strokeWidth={1.75} />
            <div className="min-w-0">
              <p className="text-sm font-semibold brand-text">
                Acesso VIP — Agendamento exclusivo
              </p>
              <p className="text-xs text-zinc-400">
                {preselectedBarber
                  ? `Seus horários diretamente com ${preselectedBarber.name}`
                  : 'Profissional não encontrado, escolha entre os disponíveis.'}
              </p>
            </div>
          </div>
        ) : (
          <div className="mb-5 flex items-center gap-3 rounded-xl border border-chumbo-700 bg-chumbo-900 px-4 py-3 animate-fade-in-up">
            <Globe className="h-5 w-5 shrink-0 text-zinc-400" strokeWidth={1.75} />
            <div className="min-w-0">
              <p className="text-sm font-semibold text-zinc-200">
                Agendamento Público
              </p>
              <p className="text-xs text-zinc-500">
                Escolha entre os profissionais disponíveis da barbearia.
              </p>
            </div>
          </div>
        )}

        {/* Step indicator */}
        <div className="mb-6 flex items-center gap-2" role="list" aria-label="Etapas do agendamento">
            {steps.map((s, i) => {
              const Icon = s.icon;
              const isActive = s.id === step;
              const isDone = i < currentStepIdx;
              return (
                <div key={s.id} className="flex min-w-0 flex-1 items-center gap-2" role="listitem" aria-current={isActive ? 'step' : undefined}>
                  <div
                    className={cn(
                      'flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-colors',
                      isDone
                        ? 'brand-surface'
                        : isActive
                          ? 'brand-surface ring-2'
                          : 'bg-chumbo-800 text-zinc-500'
                    )}
                  >
                    {isDone ? <Check className="h-4 w-4" strokeWidth={2.5} /> : <Icon className="h-4 w-4" strokeWidth={1.75} />}
                  </div>
                  <span className={cn('truncate text-[11px] font-medium sm:text-xs', isActive ? 'brand-text' : 'text-zinc-500')}>
                    {s.label}
                  </span>
                  {i < steps.length - 1 && (
                    <div className={cn('h-px flex-1', isDone ? 'brand-border' : 'bg-chumbo-700')} />
                  )}
                </div>
              );
            })}
          </div>

        {/* Step 1: Service selection */}
        {step === 'service' && (
          <div className="animate-fade-in-up">
            <div className="mb-5">
              <h1 className="font-display text-2xl font-800 text-white tracking-tight">
                Escolha seu serviço
              </h1>
              <p className="mt-1 text-sm text-zinc-400">
                Selecione o que deseja agendar hoje.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              {services.map((svc, idx) => (
                <button
                  key={svc.id}
                  onClick={() => setSelectedServiceIdx(idx)}
                  aria-pressed={selectedServiceIdx === idx}
                  className={cn(
                    'group relative aspect-[4/5] overflow-hidden rounded-xl bg-chumbo-800 transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-couro-300 focus-visible:ring-offset-2 focus-visible:ring-offset-chumbo-950',
                    selectedServiceIdx === idx
                      ? 'brand-ring ring-offset-2 ring-offset-chumbo-950'
                      : 'hover:ring-1'
                  )}
                  aria-label={`Selecionar ${svc.title}`}
                >
                  <img
                    src={svc.image}
                    alt={svc.title}
                    className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                    loading="lazy"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-chumbo-950 via-chumbo-950/40 to-transparent" />

                  {selectedServiceIdx === idx && (
                    <div className="absolute top-2.5 right-2.5 flex h-6 w-6 items-center justify-center rounded-full brand-surface">
                      <Check className="h-3.5 w-3.5" strokeWidth={3} />
                    </div>
                  )}

                  <span className="absolute top-2.5 left-2.5 rounded-full bg-chumbo-950/80 px-2 py-0.5 text-[10px] font-semibold brand-text backdrop-blur-sm">
                    {svc.category}
                  </span>

                  <div className="absolute inset-x-0 bottom-0 p-3 text-left">
                    <h3 className="font-display text-sm font-700 text-white leading-snug">
                      {svc.title}
                    </h3>
                    <div className="mt-1 flex items-center gap-2">
                      <span className="text-xs font-semibold brand-text tnum">
                        R$ {svc.price}
                      </span>
                      <span className="flex items-center gap-0.5 text-[10px] text-zinc-400">
                        <Clock className="h-2.5 w-2.5" />
                        {svc.duration}
                      </span>
                    </div>
                  </div>
                </button>
              ))}
            </div>

            {pastAppointments.length > 0 && (<>
            <button
              onClick={() => setShowHistory((v) => !v)}
              className="mt-6 flex w-full items-center justify-between rounded-xl border border-chumbo-700 bg-chumbo-900 px-4 py-3 text-sm font-medium text-zinc-300 transition-colors hover:bg-chumbo-800"
            >
              <span className="flex items-center gap-2">
                <History className="h-4 w-4 brand-text" strokeWidth={1.75} />
                Meus agendamentos anteriores
              </span>
              <ChevronRight className={cn('h-4 w-4 text-zinc-500 transition-transform', showHistory && 'rotate-90')} />
            </button>

            {showHistory && (
              <div className="mt-3 space-y-2 animate-fade-in-up">
                {pastAppointments.map((apt) => {
                  const status = historyStatusConfig[apt.status];
                  return (
                    <div
                      key={apt.id}
                      className="flex items-center gap-3 rounded-xl border border-chumbo-700 bg-chumbo-900 px-3 py-3"
                    >
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-chumbo-800 brand-text">
                        <Scissors className="h-4 w-4" strokeWidth={1.75} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-zinc-100">{apt.service}</p>
                        <p className="truncate text-xs text-zinc-500">
                          {apt.barber} • {apt.date} às {apt.time}
                        </p>
                      </div>
                      <div className="flex flex-col items-end shrink-0">
                        <span className="text-sm font-semibold brand-text tnum">R$ {apt.price}</span>
                        <span className={cn('rounded px-1.5 py-0.5 text-[10px] font-medium', status.className)}>
                          {status.label}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            </>)}

            {selectedServiceIdx !== null && (
              <div className="sticky bottom-4 mt-6 animate-fade-in-up">
                <button
                  onClick={handleNext}
                  className="flex w-full items-center justify-center gap-2 rounded-xl brand-surface py-4 text-base font-bold shadow-lg transition-colors"
                >
                  Continuar
                  <ArrowRight className="h-5 w-5" />
                </button>
              </div>
            )}
          </div>
        )}

        {/* Step 2: Date/time + barber selection */}
        {step === 'datetime' && (
          <div className="animate-fade-in-up">
            <button
              onClick={handleBack}
              className="mb-4 flex items-center gap-1 text-sm text-zinc-400 transition-colors brand-hover-text"
            >
              <ChevronLeft className="h-4 w-4" />
              Voltar
            </button>

            <div className="mb-5">
              <h1 className="font-display text-2xl font-800 text-white tracking-tight">
                Escolha profissional e horário
              </h1>
              <p className="mt-1 text-sm text-zinc-400">
                {selectedService?.title} • R$ {selectedService?.price} • {selectedService?.duration}
              </p>
            </div>

            {/* Barber selection — visual cards */}
            <div className="mb-6">
              <p className="mb-3 text-sm font-semibold text-zinc-300">Profissional</p>

              {isBarberLocked ? (
                <div className="flex items-center gap-3 rounded-xl border brand-border brand-soft-bg px-4 py-3">
                  {preselectedBarber?.photoUrl ? (
                    <img
                      src={preselectedBarber.photoUrl}
                      alt={preselectedBarber.name}
                      className="h-12 w-12 shrink-0 rounded-full object-cover"
                    />
                  ) : (
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full brand-surface font-display text-sm font-800">
                      {preselectedBarber?.initials}
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold brand-text">
                      {preselectedBarber?.name}
                    </p>
                    <p className="text-xs text-zinc-500">
                      {preselectedBarber?.specialty}
                    </p>
                  </div>
                  <Crown className="h-5 w-5 brand-text" strokeWidth={1.75} />
                </div>
              ) : (
                <>
                  {/* "Sem preferência" card */}
                  <div className="grid grid-cols-3 gap-3">
                    <button
                      onClick={() => setSelectedBarberId(null)}
                      className={cn(
                        'flex flex-col items-center gap-2 rounded-xl border p-3 transition-all',
                        selectedBarberId === null
                          ? 'brand-border brand-soft-bg'
                          : 'border-chumbo-700 bg-chumbo-900 hover:border-chumbo-600'
                      )}
                    >
                      <div className={cn(
                        'flex h-12 w-12 items-center justify-center rounded-full',
                        selectedBarberId === null ? 'brand-surface' : 'bg-chumbo-800 text-zinc-500'
                      )}>
                        <User className="h-5 w-5" strokeWidth={1.75} />
                      </div>
                      <span className={cn(
                        'text-[11px] font-medium text-center leading-tight',
                        selectedBarberId === null ? 'brand-text' : 'text-zinc-400'
                      )}>
                        Sem preferência
                      </span>
                    </button>
                    {visibleBarbers.map((barber) => (
                      <button
                        key={barber.id}
                        onClick={() => setSelectedBarberId(barber.id)}
                        className={cn(
                          'flex flex-col items-center gap-2 rounded-xl border p-3 transition-all',
                          selectedBarberId === barber.id
                            ? 'brand-border brand-soft-bg brand-ring'
                            : 'border-chumbo-700 bg-chumbo-900 hover:border-chumbo-600'
                        )}
                      >
                        {barber.photoUrl ? (
                          <img
                            src={barber.photoUrl}
                            alt={barber.name}
                            className={cn(
                              'h-12 w-12 rounded-full object-cover transition-all',
                              selectedBarberId === barber.id && 'brand-ring ring-offset-1 ring-offset-chumbo-900'
                            )}
                          />
                        ) : (
                          <div className={cn(
                            'flex h-12 w-12 items-center justify-center rounded-full font-display text-sm font-800',
                            selectedBarberId === barber.id
                              ? 'brand-surface'
                              : 'bg-chumbo-800 text-zinc-400'
                          )}>
                            {barber.initials}
                          </div>
                        )}
                        <div className="text-center min-w-0 w-full">
                          <p className={cn(
                            'text-[11px] font-semibold truncate',
                            selectedBarberId === barber.id ? 'brand-text' : 'text-zinc-300'
                          )}>
                            {barber.name.split(' ')[0]}
                          </p>
                          <p className="text-[9px] text-zinc-500 truncate">{barber.specialty}</p>
                        </div>
                      </button>
                    ))}
                  </div>

                  {/* Locked professionals */}
                  {lockedBarbers.length > 0 && (
                    <div className="mt-3 space-y-2">
                      {lockedBarbers.map((barber) => (
                        <div
                          key={barber.id}
                          className="flex items-center gap-3 rounded-lg border border-chumbo-700/50 bg-chumbo-900/50 px-3 py-2.5 opacity-60"
                        >
                          {barber.photoUrl ? (
                            <img src={barber.photoUrl} alt={barber.name} className="h-8 w-8 rounded-full object-cover grayscale" />
                          ) : (
                            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-chumbo-800 text-zinc-600 font-display text-xs font-700">
                              {barber.initials}
                            </div>
                          )}
                          <span className="min-w-0 flex-1 truncate text-sm text-zinc-500">
                            {barber.name}
                          </span>
                          <span className="flex items-center gap-1 rounded-md bg-chumbo-800 px-2 py-1 text-[10px] font-medium text-zinc-500">
                            <Lock className="h-2.5 w-2.5" />
                            Agenda Trancada
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Date selection */}
            <div className="mb-6">
              <p className="mb-3 text-sm font-semibold text-zinc-300">Data</p>
              <div className="flex gap-2 overflow-x-auto scrollbar-chumbo pb-1">
                {daySlots.map((day) => (
                  <button
                    key={day.date}
                    onClick={() => setSelectedDate(day.date)}
                    className={cn(
                      'shrink-0 w-16 rounded-xl border py-3 text-center transition-colors',
                      selectedDate === day.date
                        ? 'brand-border brand-surface'
                        : 'border-chumbo-700 bg-chumbo-900 hover:border-chumbo-600'
                    )}
                  >
                    <span className={cn(
                      'block text-[10px] font-medium uppercase',
                      selectedDate === day.date ? 'text-chumbo-900/70' : 'text-zinc-500'
                    )}>
                      {day.weekday}
                    </span>
                    <span className={cn(
                      'mt-1 block font-display text-base font-800',
                      selectedDate === day.date ? 'opacity-90' : 'text-zinc-200'
                    )}>
                      {day.date}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {/* Time slots */}
            {selectedDate && (
              <div className="animate-fade-in-up">
                <p className="mb-3 text-sm font-semibold text-zinc-300">Horários disponíveis</p>
                {daySlotsResult.loading && <p className="mb-3 text-sm text-zinc-400">Consultando agendas...</p>}
                {daySlotsResult.error && <p className="mb-3 text-sm text-red-400">Não foi possível consultar as agendas. Atualize a página para tentar novamente.</p>}
                <div className="grid grid-cols-4 gap-2">
                  {daySlots
                    .find((d) => d.date === selectedDate)
                    ?.slots.map((slot) => (
                      <button
                        key={slot.time}
                        disabled={!slot.available}
                        onClick={() => setSelectedTime(slot.time)}
                        className={cn(
                          'rounded-lg py-2.5 text-sm font-semibold tnum transition-colors',
                          !slot.available
                            ? 'cursor-not-allowed bg-chumbo-800 text-zinc-700 line-through'
                            : selectedTime === slot.time
                              ? 'brand-surface'
                              : 'border border-chumbo-700 bg-chumbo-900 text-zinc-300 hover:brand-border brand-hover-text'
                        )}
                      >
                        {slot.time}
                      </button>
                    ))}
                </div>
              </div>
            )}

            {selectedDate && selectedTime && (
              <div className="sticky bottom-4 mt-6 animate-fade-in-up">
                <button
                  onClick={handleNext}
                  className="flex w-full items-center justify-center gap-2 rounded-xl brand-surface py-4 text-base font-bold shadow-lg transition-colors"
                >
                  Revisar agendamento
                  <ArrowRight className="h-5 w-5" />
                </button>
              </div>
            )}
          </div>
        )}

        {/* Step 3: Summary + payment */}
        {step === 'summary' && selectedService && (
          <div className="animate-fade-in-up">
            <button
              onClick={handleBack}
              className="mb-4 flex items-center gap-1 text-sm text-zinc-400 transition-colors brand-hover-text"
            >
              <ChevronLeft className="h-4 w-4" />
              Voltar
            </button>

            <div className="mb-5">
              <h1 className="font-display text-2xl font-800 text-white tracking-tight">
                Confirme seu agendamento
              </h1>
              <p className="mt-1 text-sm text-zinc-400">
                Revise os dados do atendimento. O pagamento será feito diretamente na empresa.
              </p>
            </div>

            {/* Appointment summary card */}
            <div className="rounded-2xl border border-chumbo-700 bg-chumbo-900 p-5 mb-4">
              <div className="flex gap-4">
                <img
                  src={selectedService.image}
                  alt={selectedService.title}
                  className="h-20 w-20 rounded-xl object-cover"
                />
                <div className="min-w-0 flex-1">
                  <h3 className="font-display text-lg font-700 text-white">{selectedService.title}</h3>
                  {selectedService.description?.trim() && (
                    <div className="mt-2">
                      <p className="text-[10px] font-semibold uppercase tracking-wide text-zinc-500">
                        O que será feito
                      </p>
                      <p className="mt-0.5 whitespace-pre-line break-words text-xs leading-relaxed text-zinc-300">
                        {selectedService.description}
                      </p>
                    </div>
                  )}
                </div>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-3 border-t border-chumbo-700 pt-4">
                <div className="flex items-center gap-2">
                  <Calendar className="h-4 w-4 brand-text" strokeWidth={1.75} />
                  <div>
                    <p className="text-[10px] uppercase text-zinc-500">Data</p>
                    <p className="text-sm font-semibold text-zinc-200">{selectedDate}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Clock className="h-4 w-4 brand-text" strokeWidth={1.75} />
                  <div>
                    <p className="text-[10px] uppercase text-zinc-500">Horário</p>
                    <p className="text-sm font-semibold text-zinc-200">{selectedTime}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <User className="h-4 w-4 brand-text" strokeWidth={1.75} />
                  <div>
                    <p className="text-[10px] uppercase text-zinc-500">Profissional</p>
                    <p className="text-sm font-semibold text-zinc-200">
                      {selectedBarber?.name ?? preselectedBarber?.name ?? 'Sem preferência'}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Clock className="h-4 w-4 brand-text" strokeWidth={1.75} />
                  <div>
                    <p className="text-[10px] uppercase text-zinc-500">Duração</p>
                    <p className="text-sm font-semibold text-zinc-200">{selectedService.duration}</p>
                  </div>
                </div>
              </div>

              {settings.address && (
                <div className="mt-3 border-t border-chumbo-700 pt-3">
                  <a
                    href={settings.mapUrl || `https://maps.google.com/?q=${encodeURIComponent(settings.address)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group flex items-start gap-2"
                  >
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0 brand-text" strokeWidth={1.75} />
                    <span className="text-xs text-zinc-400 transition-colors group-brand-hover-text">
                      {settings.address}
                    </span>
                  </a>
                </div>
              )}
            </div>

            {/* Client contact */}
            <div className="rounded-2xl border border-chumbo-700 bg-chumbo-900 p-5 mb-4">
              <p className="mb-3 text-sm font-semibold text-zinc-300">Seus dados</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-zinc-400">Nome completo</label>
                  <input
                    type="text"
                    value={clientName}
                    onChange={(e) => setClientName(e.target.value)}
                    placeholder="Como você se chama"
                    className="w-full rounded-lg border border-chumbo-700 bg-chumbo-950 py-2.5 px-3 text-sm text-zinc-100 placeholder:text-zinc-600 outline-none transition-colors focus:brand-border focus:ring-1 focus:brand-ring"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-zinc-400">Telefone (WhatsApp)</label>
                  <input
                    type="tel"
                    value={clientPhone}
                    onChange={(e) => setClientPhone(e.target.value)}
                    placeholder="(11) 91234-5678"
                    className="w-full rounded-lg border border-chumbo-700 bg-chumbo-950 py-2.5 px-3 text-sm text-zinc-100 placeholder:text-zinc-600 outline-none transition-colors focus:brand-border focus:ring-1 focus:brand-ring"
                  />
                </div>
              </div>
              {contactError && (
                <p className="mt-3 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs font-medium text-red-400">
                  {contactError}
                </p>
              )}
            </div>

            {/* VIP binding notice */}
            {isVipAccess && preselectedBarber && (
              <div className="mb-4 flex items-start gap-2 rounded-xl border brand-border brand-soft-bg p-4">
                <Sparkles className="h-4 w-4 shrink-0 brand-text mt-0.5" strokeWidth={1.75} />
                <p className="text-xs brand-text leading-relaxed">
                  Você foi vinculado como cliente fixo de{' '}
                  <strong>{preselectedBarber.name}</strong>. Em
                  agendamentos futuros, a agenda dele ficará 100% liberada para você.
                </p>
              </div>
            )}

            {/* Payment method and optional manually requested deposit */}
            <div className={cn('mb-4 rounded-2xl border p-5', settings.depositEnabled ? 'border-amber-500/30 bg-amber-500/10' : 'border-emerald-500/30 bg-emerald-500/10')}>
              <div className="flex items-start gap-3">
                <CircleDollarSign className={cn('mt-0.5 h-5 w-5 shrink-0', settings.depositEnabled ? 'text-amber-300' : 'text-emerald-400')} strokeWidth={1.75} />
                <div className="min-w-0 flex-1">
                  <p className={cn('text-sm font-semibold', settings.depositEnabled ? 'text-amber-300' : 'text-emerald-400')}>
                    {settings.depositEnabled ? 'Sinal solicitado pela empresa' : 'Pagamento no estabelecimento'}
                  </p>
                  <p className={cn('mt-0.5 text-xs leading-5', settings.depositEnabled ? 'text-amber-100/80' : 'text-emerald-300/80')}>
                    {settings.depositEnabled
                      ? `Sinal de ${formatMoney(configuredDeposit(selectedService.price, settings))}. Após reservar, você poderá pedir o link pelo WhatsApp. Nenhuma cobrança será feita automaticamente.`
                      : 'Sem cobrança online. Você paga diretamente no estabelecimento, no dia do atendimento.'}
                  </p>
                </div>
                <span className="shrink-0 text-right">
                  <span className="block text-[10px] uppercase tracking-wide text-zinc-400">Total do serviço</span>
                  <span className="font-display text-xl font-800 text-white tnum">{formatMoney(selectedService.price)}</span>
                </span>
              </div>
            </div>

            {/* Confirm button */}
            <button
              onClick={handleConfirm}
              disabled={confirming}
              className="flex w-full items-center justify-center gap-2 rounded-xl brand-surface py-4 text-base font-bold shadow-lg transition-colors disabled:opacity-70"
            >
              {confirming ? (
                <>
                  <Loader2 className="h-5 w-5 animate-spin" />
                  Confirmando...
                </>
              ) : (
                <>
                  <Lock className="h-4 w-4" strokeWidth={2} />
                  Confirmar Agendamento
                </>
              )}
            </button>

            <p className="mt-3 text-center text-xs text-zinc-500">
              Ao confirmar, você concorda com a política de cancelamento da barbearia.
            </p>
          </div>
        )}
      </main>
    </div>
  );
}
