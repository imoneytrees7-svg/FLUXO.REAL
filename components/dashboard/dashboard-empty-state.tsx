'use client';

import { useState } from 'react';
import { usePathname } from 'next/navigation';
import { CalendarDays, Copy, Check, ExternalLink } from 'lucide-react';
import { EmptyState } from '@/components/ui/empty-state';
import { getShopSettings, subscribeShopSettings } from '@/lib/settings-service';
import { notifySuccess } from '@/lib/notify';
import { useEffect } from 'react';

// Shown on the dashboard when there are no upcoming appointments: guides the
// owner to share the public booking link.
export function DashboardEmptyState() {
  const pathname = usePathname();
  const [copied, setCopied] = useState(false);
  const [slug, setSlug] = useState(getShopSettings().slug);

  useEffect(() => subscribeShopSettings(() => setSlug(getShopSettings().slug)), []);

  const publicUrl = () => {
    if (typeof window === 'undefined') return `/agendar/${slug}`;
    return `${window.location.origin}/agendar/${slug}`;
  };

  const handleCopy = async () => {
    const url = publicUrl();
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
    notifySuccess('Link copiado!', 'Compartilhe com seus clientes para receber agendamentos.');
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <EmptyState
      icon={CalendarDays}
      title="Nenhum agendamento para hoje."
      description="Compartilhe seu link público para receber agendamentos!"
      action={
        <div className="flex flex-col sm:flex-row items-center gap-2">
          <button
            onClick={() => void handleCopy()}
            className="inline-flex items-center gap-2 rounded-lg bg-couro-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-couro-500"
          >
            {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            {copied ? 'Link copiado!' : 'Copiar Link da Barbearia'}
          </button>
          <a
            href={`/agendar/${slug}`}
            className="inline-flex items-center gap-1.5 rounded-lg border border-chumbo-700 px-4 py-2.5 text-sm font-medium text-zinc-300 transition-colors hover:bg-chumbo-800"
          >
            <ExternalLink className="h-4 w-4" />
            Ver página pública
          </a>
        </div>
      }
    />
  );
}
