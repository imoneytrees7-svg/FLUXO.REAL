'use client';

import { useEffect, useState } from 'react';
import { cn } from '@/lib/utils';
import { Copy, Check, Share2, Lock, Unlock, User, Globe, Pencil, ExternalLink } from 'lucide-react';
import { buildPublicLink, buildPublicPath } from '@/lib/link-service';
import type { BookingBarber } from '@/lib/booking-types';

type LinkManagerCardProps = {
  barber: BookingBarber;
  slug: string;
  whatsappMessage: string;
  onToggleLock: (professionalId: string, locked: boolean) => void;
  onRename: (professionalId: string, newName: string) => void;
};

export function LinkManagerCard({
  barber,
  slug,
  whatsappMessage,
  onToggleLock,
  onRename,
}: LinkManagerCardProps) {
  const [copied, setCopied] = useState(false);
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState(barber.name);
  const [vipUrl, setVipUrl] = useState('');
  const [vipError, setVipError] = useState('');
  const isLocked = barber.onlyFixedClients;

  useEffect(() => {
    if (!isLocked) { setVipUrl(''); setVipError(''); return; }
    let cancelled = false;
    void fetch('/api/booking/vip-link', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ professionalId: barber.id }),
    }).then(async (response) => {
      const result = await response.json().catch(() => null);
      if (!response.ok) throw new Error(result?.error || 'Não foi possível carregar o link VIP.');
      if (!cancelled) setVipUrl(result.url);
    }).catch((error) => { if (!cancelled) setVipError(error instanceof Error ? error.message : 'Não foi possível carregar o link VIP.'); });
    return () => { cancelled = true; };
  }, [barber.id, isLocked]);

  const handleSaveName = () => {
    if (nameDraft.trim()) {
      onRename(barber.id, nameDraft.trim());
    } else {
      setNameDraft(barber.name);
    }
    setEditingName(false);
  };

  const handleCopy = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const handleShareWhatsApp = (url: string) => {
    const encoded = encodeURIComponent(`${whatsappMessage}\n\n${url}`);
    window.open(`https://wa.me/?text=${encoded}`, '_blank');
  };

  const vipPath = vipUrl ? new URL(vipUrl).pathname + new URL(vipUrl).search : '#';

  return (
    <div
      className={cn(
        'rounded-2xl border p-5 transition-all duration-300 animate-fade-in-up',
        isLocked
          ? 'border-couro-600/40 bg-chumbo-900'
          : 'border-chumbo-700 bg-chumbo-900',
      )}
    >
      {/* Professional header */}
      <div className="mb-4 flex items-center gap-3">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-chumbo-800 font-display text-sm font-800 text-couro-300">
          {barber.initials}
        </div>
        <div className="min-w-0 flex-1">
          {editingName ? (
            <input
              value={nameDraft}
              onChange={(e) => setNameDraft(e.target.value)}
              onBlur={handleSaveName}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleSaveName();
                if (e.key === 'Escape') {
                  setNameDraft(barber.name);
                  setEditingName(false);
                }
              }}
              autoFocus
              className="w-full rounded-md border border-couro-500 bg-chumbo-950 px-2 py-1 font-display text-base font-700 text-white outline-none focus:ring-1 focus:ring-couro-500"
            />
          ) : (
            <button
              onClick={() => setEditingName(true)}
              className="group flex items-center gap-1.5"
            >
              <h3 className="font-display text-base font-700 text-white">
                {barber.name}
              </h3>
              <Pencil className="h-3 w-3 text-zinc-600 opacity-0 transition-opacity group-hover:opacity-100" />
            </button>
          )}
        </div>
        {isLocked && (
          <span className="flex items-center gap-1 rounded-md bg-couro-600/15 px-2 py-1 text-[10px] font-semibold text-couro-300">
            <Lock className="h-2.5 w-2.5" />
            VIP Ativo
          </span>
        )}
      </div>

      {/* Toggle switch */}
      <div className="mb-4 flex items-center justify-between rounded-xl border border-chumbo-700 bg-chumbo-950 px-4 py-3">
        <div className="flex items-center gap-2">
          {isLocked ? (
            <Lock className="h-4 w-4 text-couro-300" strokeWidth={1.75} />
          ) : (
            <Unlock className="h-4 w-4 text-zinc-500" strokeWidth={1.75} />
          )}
          <div>
            <p className="text-sm font-semibold text-zinc-200">
              Trancar Agenda (Somente Clientes VIP)
            </p>
            <p className="text-[11px] text-zinc-500">
              {isLocked
                ? 'Apenas clientes com link VIP podem agendar.'
                : 'Agenda aberta para todos os clientes.'}
            </p>
          </div>
        </div>
        <div
          className="flex shrink-0 cursor-pointer select-none items-center gap-1.5"
          onClick={() => onToggleLock(barber.id, !isLocked)}
          role="switch"
          aria-checked={isLocked}
          aria-label="Trancar agenda"
        >
          <span
            className={cn(
              'text-[10px] font-bold uppercase tracking-wide transition-colors duration-200',
              !isLocked ? 'text-zinc-300' : 'text-zinc-600',
            )}
          >
            Off
          </span>
          <span
            className={cn(
              'relative h-6 w-11 shrink-0 overflow-hidden rounded-full p-0.5 transition-colors duration-200',
              isLocked ? 'bg-couro-600' : 'bg-chumbo-700',
            )}
          >
            <span
              className={cn(
                'block h-5 w-5 rounded-full bg-white shadow-sm transition-transform duration-200',
                isLocked ? 'translate-x-[20px]' : 'translate-x-0',
              )}
            />
          </span>
          <span
            className={cn(
              'text-[10px] font-bold uppercase tracking-wide transition-colors duration-200',
              isLocked ? 'text-couro-300' : 'text-zinc-600',
            )}
          >
            On
          </span>
        </div>
      </div>

      {/* VIP link reveal (only when locked) */}
      {isLocked && (
        <div className="animate-fade-in-up space-y-3">
          {vipError && <p role="alert" className="text-xs text-red-400">{vipError}</p>}
          <div className="flex items-center gap-2 rounded-lg border border-couro-600/30 bg-couro-600/5 px-3 py-2.5">
            {vipUrl ? <a
              href={vipPath}
              target="_blank"
              rel="noopener noreferrer"
              className="min-w-0 flex-1 truncate text-xs text-couro-300 underline-offset-2 hover:underline"
            >
              {vipUrl}
            </a> : <span className="min-w-0 flex-1 truncate text-xs text-zinc-500">{vipError ? 'Link indisponível' : 'Gerando link seguro…'}</span>}
            {vipUrl && <a
              href={vipPath}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Abrir link VIP"
              className="shrink-0 text-couro-400 transition-colors hover:text-couro-300"
            >
              <ExternalLink className="h-3.5 w-3.5" />
            </a>}
          </div>
          <div className="flex items-center gap-2">
            <a
              href={vipPath}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-center gap-1.5 rounded-lg border border-chumbo-700 bg-chumbo-800 px-3 py-2.5 text-sm font-semibold text-zinc-300 transition-colors hover:bg-chumbo-700"
            >
              <ExternalLink className="h-4 w-4" />
              Testar
            </a>
            <button
              disabled={!vipUrl}
              onClick={() => handleCopy(vipUrl)}
              className={cn(
                'flex flex-1 items-center justify-center gap-1.5 rounded-lg py-2.5 text-sm font-semibold transition-colors',
                copied
                  ? 'bg-emerald-600 text-white'
                  : 'border border-chumbo-700 bg-chumbo-800 text-zinc-200 hover:bg-chumbo-700',
              )}
            >
              {copied ? (
                <>
                  <Check className="h-4 w-4" />
                  Copiado!
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" />
                  Copiar Link VIP
                </>
              )}
            </button>
            <button disabled={!vipUrl}
              onClick={() => handleShareWhatsApp(vipUrl)}
              className="flex items-center justify-center gap-1.5 rounded-lg bg-[#25D366] px-4 py-2.5 text-sm font-semibold text-white transition-opacity hover:opacity-90"
            >
              <Share2 className="h-4 w-4" />
              WhatsApp
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

type PublicLinkCardProps = {
  slug: string;
  whatsappMessage: string;
};

export function PublicLinkCard({ slug, whatsappMessage }: PublicLinkCardProps) {
  const [copied, setCopied] = useState(false);
  const publicUrl = buildPublicLink(slug);
  const publicPath = buildPublicPath(slug);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(publicUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const handleShareWhatsApp = () => {
    const encoded = encodeURIComponent(`${whatsappMessage}\n\n${publicUrl}`);
    window.open(`https://wa.me/?text=${encoded}`, '_blank');
  };

  return (
    <div className="rounded-2xl border border-couro-600/30 bg-chumbo-900 p-5 animate-fade-in-up">
      <div className="mb-4 flex items-center gap-3">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-couro-600 text-chumbo-950">
          <Globe className="h-5 w-5" strokeWidth={1.75} />
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="font-display text-base font-700 text-white">
            Link Universal da Barbearia
          </h3>
          <p className="text-xs text-zinc-500">
            Padrão do sistema — use na bio do Instagram e Google
          </p>
        </div>
        <span className="flex items-center gap-1 rounded-md bg-emerald-500/15 px-2 py-1 text-[10px] font-semibold text-emerald-400">
          <User className="h-2.5 w-2.5" />
          Ativo
        </span>
      </div>

      <div className="mb-4 flex items-center gap-2 rounded-lg border border-chumbo-700 bg-chumbo-950 px-3 py-2.5">
        <a
          href={publicPath}
          target="_blank"
          rel="noopener noreferrer"
          className="min-w-0 flex-1 truncate text-xs text-zinc-300 underline-offset-2 hover:underline"
        >
          {publicUrl}
        </a>
        <a
          href={publicPath}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Abrir link público"
          className="shrink-0 text-zinc-500 transition-colors hover:text-zinc-300"
        >
          <ExternalLink className="h-3.5 w-3.5" />
        </a>
      </div>

      <div className="flex items-center gap-2">
        <button
          onClick={handleCopy}
          className={cn(
            'flex flex-1 items-center justify-center gap-1.5 rounded-lg py-2.5 text-sm font-semibold transition-colors',
            copied
              ? 'bg-emerald-600 text-white'
              : 'border border-chumbo-700 bg-chumbo-800 text-zinc-200 hover:bg-chumbo-700',
          )}
        >
          {copied ? (
            <>
              <Check className="h-4 w-4" />
              Copiado!
            </>
            ) : (
            <>
              <Copy className="h-4 w-4" />
              Copiar Link Público
            </>
          )}
        </button>
        <button
          onClick={handleShareWhatsApp}
          className="flex items-center justify-center gap-1.5 rounded-lg bg-[#25D366] px-4 py-2.5 text-sm font-semibold text-white transition-opacity hover:opacity-90"
        >
          <Share2 className="h-4 w-4" />
          Compartilhar
        </button>
      </div>
    </div>
  );
}
