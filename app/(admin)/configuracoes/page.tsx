'use client';

import { OwnerGate } from '@/components/auth/owner-gate';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AppShell } from '@/components/layout/app-shell';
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
  Upload,
  Palette,
  MapPin,
  Clock,
  Instagram,
  Link2,
  Crown,
  MessageCircle,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { notifySuccess, notifyError } from '@/lib/notify';
import { uploadShopImage, deleteStorageAsset, UploadError } from '@/lib/service-media';
import { bookingWhatsAppMessage, WHATSAPP_MESSAGE_FIELDS, whatsappRecipient } from '@/lib/booking-whatsapp-web';
import type { LucideIcon } from 'lucide-react';

const PRESET_COLORS = ['#D97706', '#B45309', '#DC2626', '#059669', '#0284C7', '#525252'];

export default function ConfiguracoesPage() {
  const [shop, setShop] = useState<ShopSettings>(getShopSettings());
  const [saved, setSaved] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const logoInputRef = useRef<HTMLInputElement>(null);
  const bannerInputRef = useRef<HTMLInputElement>(null);

  const [cancellationFee, setCancellationFee] = useState(() => String(getShopSettings().cancellationFeePercent));
  const [cancellationWindow, setCancellationWindow] = useState(() => String(getShopSettings().cancellationWindowHours));

  useEffect(() => subscribeShopSettings(() => {
    const settings = getShopSettings();
    setShop(settings);
    setCancellationFee(String(settings.cancellationFeePercent));
    setCancellationWindow(String(settings.cancellationWindowHours));
  }), []);

  const patch = (values: Partial<ShopSettings>) => setShop((prev) => ({ ...prev, ...values }));

  const setHours = (wd: WeekDayIndex, values: Partial<DayHours>) =>
    setShop((prev) => ({
      ...prev,
      openingHours: { ...prev.openingHours, [wd]: { ...prev.openingHours[wd], ...values } },
    }));

  const handleShopImage = async (file: File, kind: 'logo' | 'banner') => {
    setUploadingImage(true);
    try {
      const url = await uploadShopImage(file, kind);
      patch(kind === 'logo' ? { logoUrl: url } : { bannerUrl: url });
    } catch (error) {
      notifyError('Erro ao enviar imagem', error instanceof UploadError ? error.message : 'Verifique o arquivo e tente novamente.');
    } finally {
      setUploadingImage(false);
    }
  };

  const handleSave = async () => {
    if (uploadingImage) return;
    const cancellationWindowHours = Number(cancellationWindow);
    const cancellationFeePercent = Number(cancellationFee);
    if (!Number.isInteger(cancellationWindowHours) || cancellationWindowHours < 0 || cancellationWindowHours > 24) {
      notifyError('Prazo inválido', 'Escolha um prazo entre 0 e 24 horas antes do serviço.');
      return;
    }
    if (!Number.isInteger(cancellationFeePercent) || cancellationFeePercent < 0 || cancellationFeePercent > 100) {
      notifyError('Taxa inválida', 'Informe uma taxa entre 0% e 100%.');
      return;
    }
    if (!Number.isFinite(shop.depositValue) || shop.depositValue < 0 ||
        (shop.depositType === 'percent' && shop.depositValue > 100) ||
        (shop.depositEnabled && shop.depositValue <= 0)) {
      notifyError('Sinal inválido', shop.depositType === 'percent'
        ? 'Informe um percentual maior que 0 e até 100%.'
        : 'Informe um valor de sinal maior que R$ 0,00.');
      return;
    }
    if (!isValidHex(shop.primaryColor) || !isValidHex(shop.backgroundColor)) {
      notifyError('Cor inválida', 'Informe uma cor hexadecimal válida para a identidade visual.');
      return;
    }
    if (shop.whatsapp.trim() && !whatsappRecipient(shop.whatsapp)) {
      notifyError('Número inválido', 'Informe o WhatsApp da barbearia com DDD, por exemplo (11) 99999-9999.');
      return;
    }
    if (shop.depositEnabled && !whatsappRecipient(shop.whatsapp)) {
      notifyError('WhatsApp necessário', 'Informe o WhatsApp da empresa para que o cliente possa solicitar o link do sinal.');
      return;
    }
    if (!shop.whatsappMessageTemplate.trim()) {
      notifyError('Mensagem vazia', 'Escreva a mensagem que deseja enviar ao cliente.');
      return;
    }
    try {
      const previous = getShopSettings();
      const next = await saveShopSettings({
        ...shop,
        slug: slugify(shop.slug),
        cancellationWindowHours,
        cancellationFeePercent,
      });
      setShop(next);
      setCancellationWindow(String(next.cancellationWindowHours));
      setCancellationFee(String(next.cancellationFeePercent));
      if (previous.logoUrl && previous.logoUrl !== next.logoUrl) void deleteStorageAsset(previous.logoUrl);
      if (previous.bannerUrl && previous.bannerUrl !== next.bannerUrl) void deleteStorageAsset(previous.bannerUrl);
      setSaved(true);
      notifySuccess('Configurações da barbearia atualizadas!');
      window.setTimeout(() => setSaved(false), 2500);
    } catch (error) {
      notifyError('Erro ao salvar', error instanceof Error ? error.message : 'Não foi possível salvar as configurações.');
    }
  };

  const colorValid = isValidHex(shop.primaryColor);
  const backgroundColorValid = isValidHex(shop.backgroundColor);
  const previewLink = useMemo(() => `/agendar/${slugify(shop.slug) || 'sua-empresa'}`, [shop.slug]);

  const sections: { id: string; label: string; icon: LucideIcon }[] = [
    { id: 'identidade', label: 'Identidade da Unidade', icon: Store },
    { id: 'visual', label: 'Identidade Visual', icon: Palette },
    { id: 'local', label: 'Localização e Horários', icon: MapPin },
    { id: 'google', label: 'Google Calendar', icon: CalendarCheck },
    { id: 'whatsapp', label: 'WhatsApp', icon: MessageCircle },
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
            <label className="mb-1.5 block text-sm font-medium text-zinc-700">Endereço do link público</label>
            <button type="button" onClick={() => patch({ slug: slugify(shop.name) })} className="mb-2 text-xs font-semibold text-couro-600 underline">
              Usar o nome da empresa
            </button>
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
              <br />Após salvar um novo endereço, atualize os links compartilhados. O endereço anterior deixará de funcionar.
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

      <section id="whatsapp" className="rounded-2xl bg-white p-5 sm:p-6 shadow-card mb-4 animate-fade-in-up">
        <div className="mb-4 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-600 text-white">
            <MessageCircle className="h-5 w-5" strokeWidth={1.75} />
          </div>
          <div>
            <h3 className="font-display text-xl font-700 text-chumbo-900">WhatsApp da barbearia</h3>
            <p className="text-sm text-zinc-500">Prepare mensagens de agendamento para envio manual pelo WhatsApp Web.</p>
          </div>
        </div>
        <label htmlFor="shop-whatsapp" className="mb-1.5 block text-sm font-medium text-zinc-700">Número da barbearia com DDD</label>
        <input id="shop-whatsapp" type="tel" autoComplete="tel" value={shop.whatsapp ?? ''}
          onChange={(event) => patch({ whatsapp: event.target.value })}
          placeholder="(11) 99999-9999"
          className="w-full rounded-lg border border-zinc-200 px-3 py-2.5 text-sm text-chumbo-900 outline-none focus:border-couro-500"
        />
        <p className="mt-2 text-xs text-zinc-500">Entre no WhatsApp Web com este número no seu navegador. Informar o número aqui não conecta automaticamente uma sessão nem envia mensagens sem sua confirmação.</p>
        <label htmlFor="shop-whatsapp-template" className="mb-1.5 mt-5 block text-sm font-medium text-zinc-700">Mensagem para o cliente</label>
        <textarea id="shop-whatsapp-template" rows={5} maxLength={1500} value={shop.whatsappMessageTemplate ?? ''}
          onChange={(event) => patch({ whatsappMessageTemplate: event.target.value })}
          className="w-full rounded-lg border border-zinc-200 px-3 py-2.5 text-sm text-chumbo-900 outline-none focus:border-couro-500"
        />
        <p className="mt-1 text-xs text-zinc-500">Campos disponíveis: {WHATSAPP_MESSAGE_FIELDS.join(', ')}</p>
        <div className="mt-4 rounded-lg bg-zinc-50 p-4">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-zinc-500">Prévia da mensagem</p>
          <p className="whitespace-pre-wrap break-words text-sm text-zinc-700">{bookingWhatsAppMessage(shop.whatsappMessageTemplate ?? '', {
            client: 'Ana Silva', service: 'Corte', dateIso: '2026-10-15', time: '14:00', professional: 'João',
          }, shop)}</p>
        </div>
        <p className="mt-3 text-xs text-zinc-500">Depois de salvar, abra a Agenda e use “Enviar WhatsApp” no agendamento desejado. Confira a conversa e toque em Enviar.</p>
      </section>

      {/* Section: Identidade visual */}
      <section id="visual" className="rounded-2xl bg-white p-5 sm:p-6 shadow-card mb-4 animate-fade-in-up">
        <div className="mb-4 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-chumbo-900 text-couro-300">
            <Palette className="h-5 w-5" strokeWidth={1.75} />
          </div>
          <div>
            <h3 className="font-display text-xl font-700 text-chumbo-900">Identidade Visual</h3>
            <p className="text-sm text-zinc-500">Logo, capa e cores do agendamento e do painel de controle.</p>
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
                disabled={uploadingImage}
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
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleShopImage(file, 'logo');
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
                disabled={uploadingImage}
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
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleShopImage(file, 'banner');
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

        <div className="mt-6 border-t border-zinc-100 pt-5">
          <label htmlFor="dashboard-background-color" className="mb-2 block text-sm font-medium text-zinc-700">
            Cor de Fundo do Dashboard
          </label>
          <div className="flex flex-wrap items-center gap-3">
            <input
              id="dashboard-background-color"
              type="color"
              value={backgroundColorValid ? shop.backgroundColor : '#1C1917'}
              onChange={(e) => patch({ backgroundColor: e.target.value })}
              className="h-10 w-14 cursor-pointer rounded-lg border border-zinc-200 bg-white p-1"
              title="Escolher cor de fundo do dashboard"
            />
            <input
              type="text"
              aria-label="Código hexadecimal da cor de fundo"
              value={shop.backgroundColor}
              onChange={(e) => patch({ backgroundColor: e.target.value })}
              maxLength={7}
              placeholder="#1C1917"
              className={cn(
                'w-28 rounded-lg border px-3 py-2 text-sm tnum outline-none transition-colors',
                backgroundColorValid
                  ? 'border-zinc-200 text-chumbo-900 focus:border-couro-500 focus:ring-1 focus:ring-couro-500'
                  : 'border-red-300 text-red-600 focus:border-red-400 focus:ring-1 focus:ring-red-200',
              )}
            />
            <span className="text-xs text-zinc-500">Aplicada apenas ao dashboard desta empresa.</span>
          </div>
          <div className="mt-4 rounded-xl border border-zinc-200 p-3">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-zinc-400">Prévia do fundo do painel</p>
            <div
              className="flex h-20 items-end rounded-lg p-3"
              style={{ backgroundColor: backgroundColorValid ? shop.backgroundColor : '#1C1917' }}
            >
              <span className="rounded-md px-3 py-1.5 text-sm font-semibold text-white" style={{ backgroundColor: `${backgroundColorValid ? shop.backgroundColor : '#1C1917'}CC` }}>
                Fluxo Real · Visão Geral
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
          <p className="text-sm text-zinc-600">Autorize a conta Google de cada profissional individualmente.</p>
          <a href="/minha-agenda" className="rounded-lg bg-couro-600 px-4 py-2 text-sm font-semibold text-white">
            Gerenciar agendas
          </a>
        </div>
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
        <div className="mt-4 rounded-xl border border-zinc-200 p-4">
          <label className="flex cursor-pointer items-start gap-3">
            <input
              type="checkbox"
              checked={shop.depositEnabled}
              onChange={(event) => patch({ depositEnabled: event.target.checked })}
              className="mt-1 h-4 w-4 accent-amber-700"
            />
            <span>
              <span className="block text-sm font-semibold text-chumbo-900">Solicitar sinal para reservar</span>
              <span className="mt-1 block text-xs leading-5 text-zinc-500">
                Ao concluir o agendamento, o cliente verá o valor do sinal e poderá pedir o link de pagamento pelo WhatsApp. A cobrança e o envio do link continuam manuais nesta fase.
              </span>
            </span>
          </label>
          {shop.depositEnabled && (
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="deposit-type" className="mb-1.5 block text-sm font-medium text-zinc-700">Definir sinal como</label>
                <select id="deposit-type" value={shop.depositType}
                  onChange={(event) => patch({ depositType: event.target.value === 'percent' ? 'percent' : 'fixed' })}
                  className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2.5 text-sm text-chumbo-900 outline-none focus:border-couro-500">
                  <option value="fixed">Valor fixo (R$)</option>
                  <option value="percent">Percentual do serviço (%)</option>
                </select>
              </div>
              <div>
                <label htmlFor="deposit-value" className="mb-1.5 block text-sm font-medium text-zinc-700">
                  {shop.depositType === 'percent' ? 'Percentual do sinal' : 'Valor do sinal'}
                </label>
                <div className="relative">
                  <input id="deposit-value" type="number" min="0.01" max={shop.depositType === 'percent' ? 100 : undefined}
                    step={shop.depositType === 'percent' ? '1' : '0.01'} value={shop.depositValue}
                    onChange={(event) => patch({ depositValue: event.target.value === '' ? 0 : Number(event.target.value) })}
                    className="w-full rounded-lg border border-zinc-200 px-3 py-2.5 pr-10 text-sm text-chumbo-900 outline-none focus:border-couro-500" />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-zinc-400">{shop.depositType === 'percent' ? '%' : 'R$'}</span>
                </div>
              </div>
            </div>
          )}
          <p className="mt-3 text-xs leading-5 text-zinc-500">
            O sinal fica registrado como pendente. Nenhum pagamento será processado automaticamente; o valor nunca ultrapassa o preço do serviço.
          </p>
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
              Janela para cancelamento sem taxa (horas, até 24)
            </label>
            <div className="relative">
              <input
                type="number"
                min="0"
                max="24"
                step="1"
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
          A regra registrada prevê {cancellationFee}% para cancelamentos feitos com menos de {cancellationWindow}h de antecedência. O Fluxo Real não cobra essa taxa automaticamente.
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
            disabled={uploadingImage}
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
