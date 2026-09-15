'use client';

import { OwnerGate } from '@/components/auth/owner-gate';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AppShell } from '@/components/layout/app-shell';
import { fetchCalendarConnection, setCalendarConnection, fetchGoogleEvents } from '@/lib/google-calendar-service';
import {
  getShopSettings,
  saveShopSettings,
  subscribeShopSettings,
} from '@/lib/settings-service';
import {
  defaultOpeningHours,
  slugify,
  type DayHours,
  type ShopSettings,
} from '@/lib/settings-types';
import { isValidHex } from '@/lib/color';
import type { WeekDayIndex } from '@/lib/barber-types';
import { WEEKDAY_LABELS, WEEKDAY_ORDER } from '@/lib/barber-types';
import {
  Settings,
  Store,
  CalendarCheck,
  CreditCard,
  Percent,
  Check,
  Plug,
  Upload,
  Palette,
  MapPin,
  Clock,
  Instagram,
  Link2,
  Crown,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { notifySuccess, notifyError, notifyInfo } from '@/lib/notify';
import type { LucideIcon } from 'lucide-react';

type IntegrationStatus = 'conectado' | 'desconectado';

const PRESET_COLORS = ['#D97706', '#B45309', '#DC2626', '#059669', '#0284C7', '#525252'];

export default function ConfiguracoesPage() {
  const [shop, setShop] = useState<ShopSettings>(getShopSettings());
  const [saved, setSaved] = useState(false);
  const logoInputRef = useRef<HTMLInputElement>(null);
  const bannerInputRef = useRef<HTMLInputElement>(null);

  const [calendarStatus, setCalendarStatus] = useState<IntegrationStatus>('desconectado');
  const [calendarEmail, setCalendarEmail] = useState('');
  const [calendarBusy, setCalendarBusy] = useState(false);
  const [calendarEvents, setCalendarEvents] = useState<{ id: string; title: string; dateIso: string; startTime: string; endTime: string }[]>([]);

  const [cancellationFee, setCancellationFee] = useState('50');
  const [cancellationWindow, setCancellationWindow] = useState('3');

  useEffect(() => subscribeShopSettings(() => setShop(getShopSettings())), []);

  const loadCalendarState = async () => {
    setCalendarBusy(true);
    const [connection, events] = await Promise.all([fetchCalendarConnection(), fetchGoogleEvents()]);
    setCalendarStatus(connection.connected ? 'conectado' : 'desconectado');
    setCalendarEmail(connection.email);
    setCalendarEvents(events.filter((e) => e.source === 'google').slice(0, 4));
    setCalendarBusy(false);
  };

  useEffect(() => {
    loadCalendarState();
  }, []);

  const toggleCalendar = async () => {
    setCalendarBusy(true);
    const willConnect = calendarStatus !== 'conectado';
    try {
      await setCalendarConnection(willConnect);
      await loadCalendarState();
      if (willConnect) {
        notifySuccess(
          'Google Agenda conectado e sincronizado!',
          'Os agendamentos passarão a aparecer no calendário.',
        );
      } else {
        notifyInfo('Google Agenda desconectado.', 'A sincronização foi pausada.');
      }
    } catch {
      notifyError('Erro na integração', 'Não foi possível alterar a conexão. Tente novamente.');
    } finally {
      setCalendarBusy(false);
    }
  };

  const patch = (values: Partial<ShopSettings>) => setShop((prev) => ({ ...prev, ...values }));

  const setHours = (wd: WeekDayIndex, values: Partial<DayHours>) =>
    setShop((prev) => ({
      ...prev,
      openingHours: { ...prev.openingHours, [wd]: { ...prev.openingHours[wd], ...values } },
    }));

  const readFileAsDataUrl = (file: File, apply: (dataUrl: string) => void) => {
    const reader = new FileReader();
    reader.onload = () => apply(String(reader.result ?? ''));
    reader.readAsDataURL(file);
  };

  const handleSave = async () => {
    try {
      const next = await saveShopSettings({
        ...shop,
        slug: slugify(shop.slug),
        primaryColor: isValidHex(shop.primaryColor) ? shop.primaryColor : '#D97706',
      });
      setShop(next);
      setSaved(true);
      notifySuccess('Configurações da barbearia atualizadas!');
      window.setTimeout(() => setSaved(false), 2500);
    } catch {
      notifyError('Erro ao salvar', 'Não foi possível salvar as configurações. Tente novamente.');
    }
  };

  const colorValid = isValidHex(shop.primaryColor);
  const previewLink = useMemo(() => `/agendar/${slugify(shop.slug) || 'barbearia-navalha'}`, [shop.slug]);

  const sections: { id: string; label: string; icon: LucideIcon }[] = [
    { id: 'identidade', label: 'Identidade da Unidade', icon: Store },
    { id: 'visual', label: 'Identidade Visual', icon: Palette },
    { id: 'local', label: 'Localização e Horários', icon: MapPin },
    { id: 'google', label: 'Google Calendar', icon: CalendarCheck },
    { id: 'pagamentos', label: 'Pagamentos', icon: CreditCard },
    { id: 'cancelamento', label: 'Taxa de Cancelamento', icon: Percent },
  ];

  return (
    <OwnerGate>
    <AppShell>
      {/* Header */}
      <div className="mb-6">
        <div className="flex items-center gap-2 text-sm text-zinc-400 mb-1">
          <Settings className="h-4 w-4" strokeWidth={1.75} />
          <span>White-Label, Integrações e Preferências</span>
        </div>
        <h1 className="font-display text-3xl font-800 text-white tracking-tight">
          Configurações
        </h1>
        <p className="mt-1 text-sm text-zinc-400 max-w-md">
          Personalize a identidade da sua unidade, o visual do agendamento do cliente
          e as integrações.
        </p>
      </div>

      {/* Section: Identidade da unidade */}
      <section id="identidade" className="rounded-2xl bg-white p-5 sm:p-6 shadow-card mb-4 animate-fade-in-up">
        <div className="mb-4 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-couro-600 text-white">
            <Store className="h-5 w-5" strokeWidth={1.75} />
          </div>
          <div>
            <h3 className="font-display text-xl font-700 text-chumbo-900">Identidade da Unidade</h3>
            <p className="text-sm text-zinc-500">Informações exibidas na vitrine pública do cliente.</p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-zinc-700">Nome do Estabelecimento</label>
            <input
              type="text"
              value={shop.name}
              onChange={(e) => patch({ name: e.target.value })}
              className="w-full rounded-lg border border-zinc-200 px-3 py-2.5 text-sm text-chumbo-900 outline-none transition-colors focus:border-couro-500 focus:ring-1 focus:ring-couro-500"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium text-zinc-700">Slogan</label>
            <input
              type="text"
              value={shop.tagline}
              onChange={(e) => patch({ tagline: e.target.value })}
              className="w-full rounded-lg border border-zinc-200 px-3 py-2.5 text-sm text-chumbo-900 outline-none transition-colors focus:border-couro-500 focus:ring-1 focus:ring-couro-500"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium text-zinc-700">Slug da URL</label>
            <div className="flex items-center rounded-lg border border-zinc-200 px-3 py-2.5 focus-within:border-couro-500 focus-within:ring-1 focus-within:ring-couro-500">
              <span className="text-xs text-zinc-400 shrink-0">/agendar/</span>
              <input
                type="text"
                value={shop.slug}
                onChange={(e) => patch({ slug: slugify(e.target.value) })}
                className="w-full text-sm text-chumbo-900 outline-none"
              />
            </div>
            <p className="mt-1 text-xs text-zinc-400">
              Link público: <span className="font-medium text-zinc-600">{previewLink}</span>
            </p>
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium text-zinc-700">Telefone de Contato</label>
            <input
              type="text"
              value={shop.phone}
              onChange={(e) => patch({ phone: e.target.value })}
              className="w-full rounded-lg border border-zinc-200 px-3 py-2.5 text-sm text-chumbo-900 outline-none transition-colors focus:border-couro-500 focus:ring-1 focus:ring-couro-500"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1.5 flex items-center gap-1.5 text-sm font-medium text-zinc-700">
              <Instagram className="h-3.5 w-3.5" />
              Link do Instagram
            </label>
            <input
              type="url"
              value={shop.instagram}
              onChange={(e) => patch({ instagram: e.target.value })}
              placeholder="https://instagram.com/suabarbearia"
              className="w-full rounded-lg border border-zinc-200 px-3 py-2.5 text-sm text-chumbo-900 outline-none transition-colors focus:border-couro-500 focus:ring-1 focus:ring-couro-500"
            />
          </div>
        </div>
      </section>

      {/* Section: Identidade visual */}
      <section id="visual" className="rounded-2xl bg-white p-5 sm:p-6 shadow-card mb-4 animate-fade-in-up">
        <div className="mb-4 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-chumbo-900 text-couro-300">
            <Palette className="h-5 w-5" strokeWidth={1.75} />
          </div>
          <div>
            <h3 className="font-display text-xl font-700 text-chumbo-900">Identidade Visual</h3>
            <p className="text-sm text-zinc-500">Logo, capa e cor aplicados na tela de agendamento.</p>
          </div>
        </div>

        <div className="mb-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="flex items-center gap-4">
            <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-chumbo-900 text-couro-300 text-xl font-800 font-display">
              {shop.logoUrl ? (
                <img src={shop.logoUrl} alt="Logo" className="h-full w-full object-cover" />
              ) : (
                shop.name.slice(0, 2).toUpperCase()
              )}
            </div>
            <div>
              <button
                type="button"
                onClick={() => logoInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 px-3 py-2 text-sm font-medium text-zinc-600 transition-colors hover:bg-zinc-50"
              >
                <Upload className="h-4 w-4" />
                Trocar Logo
              </button>
              {shop.logoUrl && (
                <button
                  type="button"
                  onClick={() => patch({ logoUrl: null })}
                  className="ml-2 text-xs text-zinc-400 underline hover:text-red-500"
                >
                  remover
                </button>
              )}
            </div>
            <input
              ref={logoInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) readFileAsDataUrl(file, (url) => patch({ logoUrl: url }));
                e.target.value = '';
              }}
            />
          </div>

          <div>
            <div className="flex h-16 w-full items-center justify-end overflow-hidden rounded-2xl bg-chumbo-800 bg-cover bg-center"
              style={shop.bannerUrl ? { backgroundImage: `url(${shop.bannerUrl})` } : undefined}
            >
              {!shop.bannerUrl && <span className="px-3 text-xs text-zinc-500">Sem capa</span>}
            </div>
            <div className="mt-2">
              <button
                type="button"
                onClick={() => bannerInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 px-3 py-2 text-sm font-medium text-zinc-600 transition-colors hover:bg-zinc-50"
              >
                <Upload className="h-4 w-4" />
                {shop.bannerUrl ? 'Trocar Capa' : 'Enviar Capa'}
              </button>
              {shop.bannerUrl && (
                <button
                  type="button"
                  onClick={() => patch({ bannerUrl: null })}
                  className="ml-2 text-xs text-zinc-400 underline hover:text-red-500"
                >
                  remover
                </button>
              )}
            </div>
            <input
              ref={bannerInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) readFileAsDataUrl(file, (url) => patch({ bannerUrl: url }));
                e.target.value = '';
              }}
            />
          </div>
        </div>

        <div>
          <label className="mb-2 block text-sm font-medium text-zinc-700">Cor Primária</label>
          <div className="flex flex-wrap items-center gap-3">
            <input
              type="color"
              value={colorValid ? shop.primaryColor : '#D97706'}
              onChange={(e) => patch({ primaryColor: e.target.value })}
              className="h-10 w-14 cursor-pointer rounded-lg border border-zinc-200 bg-white p-1"
              title="Escolher cor"
            />
            <input
              type="text"
              value={shop.primaryColor}
              onChange={(e) => patch({ primaryColor: e.target.value })}
              className={cn(
                'w-28 rounded-lg border px-3 py-2 text-sm tnum outline-none transition-colors',
                colorValid
                  ? 'border-zinc-200 text-chumbo-900 focus:border-couro-500 focus:ring-1 focus:ring-couro-500'
                  : 'border-red-300 text-red-600 focus:border-red-400 focus:ring-1 focus:ring-red-200',
              )}
            />
            <div className="flex gap-1.5">
              {PRESET_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => patch({ primaryColor: c })}
                  title={c}
                  className={cn(
                    'h-8 w-8 rounded-lg border-2 transition-transform hover:scale-110',
                    shop.primaryColor.toLowerCase() === c.toLowerCase() ? 'border-chumbo-900' : 'border-transparent',
                  )}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
          </div>

          {/* Live button preview */}
          <div className="mt-4 rounded-xl border border-zinc-200 p-4">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-zinc-400">
              Prévia nos botões do cliente
            </p>
            <div className="flex flex-wrap gap-2">
              <span
                className="rounded-lg px-4 py-2 text-sm font-bold"
                style={{ backgroundColor: colorValid ? shop.primaryColor : '#D97706', color: readableOnSafe(shop.primaryColor) }}
              >
                Confirmar horário
              </span>
              <span
                className="rounded-lg border-2 px-4 py-2 text-sm font-bold"
                style={{ borderColor: colorValid ? shop.primaryColor : '#D97706', color: colorValid ? shop.primaryColor : '#D97706' }}
              >
                14:30
              </span>
              <span
                className="rounded-lg px-3 py-2 text-xs font-semibold"
                style={{ backgroundColor: `${colorValid ? shop.primaryColor : '#D97706'}1A`, color: colorValid ? shop.primaryColor : '#D97706' }}
              >
                Etapa concluída
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Section: Localização e horários */}
      <section id="local" className="rounded-2xl bg-white p-5 sm:p-6 shadow-card mb-4 animate-fade-in-up">
        <div className="mb-4 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-chumbo-900 text-couro-300">
            <MapPin className="h-5 w-5" strokeWidth={1.75} />
          </div>
          <div>
            <h3 className="font-display text-xl font-700 text-chumbo-900">Localização e Horários</h3>
            <p className="text-sm text-zinc-500">Endereço exibido ao cliente e horários de funcionamento da casa.</p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-zinc-700">Endereço Completo</label>
            <input
              type="text"
              value={shop.address}
              onChange={(e) => patch({ address: e.target.value })}
              className="w-full rounded-lg border border-zinc-200 px-3 py-2.5 text-sm text-chumbo-900 outline-none transition-colors focus:border-couro-500 focus:ring-1 focus:ring-couro-500"
            />
          </div>
          <div>
            <label className="mb-1.5 flex items-center gap-1.5 text-sm font-medium text-zinc-700">
              <Link2 className="h-3.5 w-3.5" />
              Link do Mapa (Google Maps)
            </label>
            <input
              type="url"
              value={shop.mapUrl}
              onChange={(e) => patch({ mapUrl: e.target.value })}
              placeholder="https://maps.google.com/..."
              className="w-full rounded-lg border border-zinc-200 px-3 py-2.5 text-sm text-chumbo-900 outline-none transition-colors focus:border-couro-500 focus:ring-1 focus:ring-couro-500"
            />
            {shop.address && (
              <a
                href={shop.mapUrl || `https://maps.google.com/?q=${encodeURIComponent(shop.address)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-1 inline-block text-xs text-couro-700 underline"
              >
                Testar no mapa
              </a>
            )}
          </div>
        </div>

        <div className="mt-5">
          <p className="mb-2 flex items-center gap-1.5 text-sm font-medium text-zinc-700">
            <Clock className="h-3.5 w-3.5" />
            Horário de Funcionamento
          </p>
          <div className="space-y-2">
            {WEEKDAY_ORDER.map((wd) => {
              const day = shop.openingHours[wd];
              return (
                <div key={wd} className="flex flex-wrap items-center gap-2 rounded-xl border border-zinc-200 p-2.5">
                  <button
                    type="button"
                    onClick={() => setHours(wd, { open: !day.open })}
                    className={cn(
                      'w-24 rounded-lg py-1.5 text-xs font-bold transition-colors',
                      day.open ? 'bg-emerald-50 text-emerald-600' : 'bg-zinc-100 text-zinc-400',
                    )}
                  >
                    {day.open ? 'Aberto' : 'Fechado'}
                  </button>
                  <span className="w-20 text-sm font-semibold text-chumbo-900">{WEEKDAY_LABELS[wd]}</span>
                  {day.open && (
                    <>
                      <input
                        type="time"
                        value={day.start}
                        onChange={(e) => setHours(wd, { start: e.target.value })}
                        className="rounded-md border border-zinc-200 px-2 py-1.5 text-xs text-chumbo-900 outline-none focus:border-couro-500 [color-scheme:light]"
                      />
                      <span className="text-xs text-zinc-400">até</span>
                      <input
                        type="time"
                        value={day.end}
                        onChange={(e) => setHours(wd, { end: e.target.value })}
                        className="rounded-md border border-zinc-200 px-2 py-1.5 text-xs text-chumbo-900 outline-none focus:border-couro-500 [color-scheme:light]"
                      />
                    </>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Section: Google Calendar */}
      <section id="google" className="rounded-2xl bg-white p-5 sm:p-6 shadow-card mb-4 animate-fade-in-up">
        <div className="mb-4 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-chumbo-900 text-couro-300">
            <CalendarCheck className="h-5 w-5" strokeWidth={1.75} />
          </div>
          <div>
            <h3 className="font-display text-xl font-700 text-chumbo-900">Integração Google Calendar</h3>
            <p className="text-sm text-zinc-500">Sincronize a agenda com o calendário dos profissionais.</p>
          </div>
        </div>

        <div className="flex items-center justify-between rounded-xl border border-zinc-200 p-4">
          <div className="flex items-center gap-3">
            <div
              className={cn(
                'flex h-10 w-10 items-center justify-center rounded-lg',
                calendarStatus === 'conectado' ? 'bg-emerald-50' : 'bg-zinc-100'
              )}
            >
              {calendarStatus === 'conectado' ? (
                <Check className="h-5 w-5 text-emerald-600" strokeWidth={2} />
              ) : (
                <Plug className="h-5 w-5 text-zinc-400" strokeWidth={1.75} />
              )}
            </div>
            <div>
              <p className="flex items-center gap-2 text-sm font-semibold text-chumbo-900">
                {calendarBusy
                  ? 'Sincronizando...'
                  : calendarStatus === 'conectado'
                    ? 'Google Agenda Conectado e Sincronizado'
                    : 'Desconectado'}
                {calendarStatus === 'conectado' && !calendarBusy && (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-emerald-600">
                    <span className="relative flex h-1.5 w-1.5">
                      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-500 opacity-75" />
                      <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-500" />
                    </span>
                    ao vivo
                  </span>
                )}
              </p>
              <p className="text-xs text-zinc-500">
                {calendarStatus === 'conectado'
                  ? `${calendarEmail || 'navalha.barberia@gmail.com'} • Sincronização ativa`
                  : 'Conecte para sincronizar agendamentos bidirecionalmente.'}
              </p>
            </div>
          </div>
          <button
            onClick={toggleCalendar}
            disabled={calendarBusy}
            className={cn(
              'shrink-0 rounded-lg px-4 py-2 text-sm font-semibold transition-colors disabled:opacity-60',
              calendarStatus === 'conectado'
                ? 'border border-zinc-200 text-zinc-600 hover:bg-zinc-50'
                : 'bg-couro-600 text-white hover:bg-couro-700'
            )}
          >
            {calendarStatus === 'conectado' ? 'Desconectar' : 'Conectar'}
          </button>
        </div>

        {calendarStatus === 'conectado' && calendarEvents.length > 0 && (
          <div className="mt-3 rounded-xl border border-zinc-200 p-4">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-zinc-500">
              Próximos bloqueios sincronizados do Google
            </p>
            <div className="space-y-2">
              {calendarEvents.map((event) => (
                <div key={event.id} className="flex items-center justify-between text-sm">
                  <span className="min-w-0 flex-1 truncate text-chumbo-900">{event.title}</span>
                  <span className="shrink-0 text-xs text-zinc-500 tnum">
                    {event.dateIso.split('-').reverse().join('/')} • {event.startTime}–{event.endTime}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Section: Pagamentos — on-site only mode */}
      <section id="pagamentos" className="mb-4 animate-fade-in-up rounded-2xl bg-white p-5 sm:p-6 shadow-card">
        <div className="mb-4 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-chumbo-900 text-couro-300">
            <CreditCard className="h-5 w-5" strokeWidth={1.75} />
          </div>
          <div>
            <h3 className="font-display text-xl font-700 text-chumbo-900">Modo de Pagamento</h3>
            <p className="text-sm text-zinc-500">Como o cliente quita o atendimento.</p>
          </div>
        </div>
        <div className="flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-100">
            <Check className="h-5 w-5 text-emerald-600" strokeWidth={2} />
          </span>
          <div>
            <p className="text-sm font-bold text-emerald-700">No Estabelecimento (Ativo)</p>
            <p className="text-xs text-emerald-600/80">
              Sem cobrança online. O cliente agenda sem pagar e quita o valor diretamente na barbearia.
            </p>
          </div>
        </div>
      </section>

      {/* Section: Taxa de Cancelamento */}
      <section id="cancelamento" className="rounded-2xl bg-white p-5 sm:p-6 shadow-card mb-6 animate-fade-in-up">
        <div className="mb-4 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-chumbo-900 text-couro-300">
            <Percent className="h-5 w-5" strokeWidth={1.75} />
          </div>
          <div>
            <h3 className="font-display text-xl font-700 text-chumbo-900">Taxa de Cancelamento</h3>
            <p className="text-sm text-zinc-500">Política aplicada quando o cliente cancela fora da janela permitida.</p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-zinc-700">
              Janela para cancelamento gratuito (horas antes)
            </label>
            <div className="relative">
              <input
                type="number"
                min="0"
                value={cancellationWindow}
                onChange={(e) => setCancellationWindow(e.target.value)}
                className="w-full rounded-lg border border-zinc-200 px-3 py-2.5 pr-10 text-sm text-chumbo-900 tnum outline-none transition-colors focus:border-couro-500 focus:ring-1 focus:ring-couro-500"
              />
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-zinc-400">h</span>
            </div>
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium text-zinc-700">
              Taxa de retenção (%)
            </label>
            <div className="relative">
              <input
                type="number"
                min="0"
                max="100"
                value={cancellationFee}
                onChange={(e) => setCancellationFee(e.target.value)}
                className="w-full rounded-lg border border-zinc-200 px-3 py-2.5 pr-10 text-sm text-chumbo-900 tnum outline-none transition-colors focus:border-couro-500 focus:ring-1 focus:ring-couro-500"
              />
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-zinc-400">%</span>
            </div>
          </div>
        </div>

        <p className="mt-3 text-xs text-zinc-500 leading-relaxed">
          Clientes que cancelam com menos de {cancellationWindow}h de antecedência
          pagam {cancellationFee}% do valor do serviço como taxa de retenção.
        </p>
      </section>

      {/* Sticky save bar */}
      <div className="sticky bottom-20 z-20 mb-4 lg:bottom-4">
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-chumbo-700 bg-chumbo-900/95 px-4 py-3 shadow-card backdrop-blur">
          <span className="text-xs text-zinc-400">
            {saved ? 'Configurações salvas com sucesso.' : 'Alterações não salvas são perdidas ao sair.'}
          </span>
          <button
            onClick={handleSave}
            className={cn(
              'shrink-0 rounded-lg px-5 py-2.5 text-sm font-semibold transition-colors',
              saved ? 'bg-emerald-600 text-white' : 'bg-couro-600 text-white hover:bg-couro-700',
            )}
          >
            {saved ? 'Salvo' : 'Salvar Configurações'}
          </button>
        </div>
      </div>
    </AppShell>
    </OwnerGate>
  );
}

function readableOnSafe(hex: string): string {
  try {
    const { r, g, b } = { r: 0, g: 0, b: 0 };
    void r; void g; void b;
    // inline luminance check without importing color helpers
    const clean = hex.replace('#', '');
    const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
    const rr = parseInt(full.slice(0, 2), 16) || 0;
    const gg = parseInt(full.slice(2, 4), 16) || 0;
    const bb = parseInt(full.slice(4, 6), 16) || 0;
    const lum = (0.299 * rr + 0.587 * gg + 0.114 * bb) / 255;
    return lum > 0.6 ? '#0C0A09' : '#FFFFFF';
  } catch {
    return '#FFFFFF';
  }
}
