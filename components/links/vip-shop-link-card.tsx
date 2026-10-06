'use client';

import { useEffect, useState } from 'react';
import { cn } from '@/lib/utils';
import { Copy, Check, Crown, ExternalLink, Share2 } from 'lucide-react';

type VipShopLinkCardProps = {
  slug: string;
  whatsappMessage: string;
};

// Shop-wide VIP access: anyone with the link sees ALL professionals,
// including those whose agendas are locked on the public link.
export function VipShopLinkCard({ slug, whatsappMessage }: VipShopLinkCardProps) {
  const [copied, setCopied] = useState(false);
  const [vipUrl, setVipUrl] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    void fetch('/api/booking/vip-link', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({}),
    }).then(async (response) => {
      const result = await response.json().catch(() => null);
      if (!response.ok) throw new Error(result?.error || 'Não foi possível criar o link VIP.');
      if (!cancelled) setVipUrl(result.url);
    }).catch((reason) => { if (!cancelled) setError(reason instanceof Error ? reason.message : 'Não foi possível criar o link VIP.'); });
    return () => { cancelled = true; };
  }, [slug]);
  const vipPath = vipUrl ? new URL(vipUrl).pathname + new URL(vipUrl).search : '#';

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(vipUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const handleShareWhatsApp = () => {
    const encoded = encodeURIComponent(`${whatsappMessage}\n\n${vipUrl}`);
    window.open(`https://wa.me/?text=${encoded}`, '_blank');
  };

  return (
    <div className="rounded-2xl border border-couro-600/40 bg-chumbo-900 p-5 animate-fade-in-up">
      <div className="mb-4 flex items-center gap-3">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-couro-600 text-chumbo-950">
          <Crown className="h-5 w-5" strokeWidth={1.75} />
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="font-display text-base font-700 text-white">
            Link para Clientes VIPs
          </h3>
          <p className="text-xs text-zinc-500">
            Acesso exclusivo: quem tiver este link vê todos os profissionais,
            inclusive os de agenda trancada.
          </p>
        </div>
        <span className="flex shrink-0 items-center gap-1 rounded-md bg-couro-600/15 px-2 py-1 text-[10px] font-semibold text-couro-300">
          <Crown className="h-2.5 w-2.5" />
          VIP
        </span>
      </div>

      {error && <p role="alert" className="mb-3 text-xs text-red-400">{error}</p>}

      <div className="mb-4 flex items-center gap-2 rounded-lg border border-couro-600/30 bg-chumbo-950 px-3 py-2.5">
        {vipUrl ? <a
          href={vipPath}
          target="_blank"
          rel="noopener noreferrer"
          className="min-w-0 flex-1 truncate text-xs text-couro-300 underline-offset-2 hover:underline"
        >
          {vipUrl}
        </a> : <span className="min-w-0 flex-1 truncate text-xs text-zinc-500">{error ? 'Link indisponível' : 'Gerando link seguro…'}</span>}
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
        <button disabled={!vipUrl}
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
              Copiar Link
            </>
          )}
        </button>
        <button disabled={!vipUrl}
          onClick={handleShareWhatsApp}
          className="flex items-center justify-center gap-1.5 rounded-lg bg-[#25D366] px-4 py-2.5 text-sm font-semibold text-white transition-opacity hover:opacity-90"
        >
          <Share2 className="h-4 w-4" />
          WhatsApp
        </button>
      </div>
    </div>
  );
}
