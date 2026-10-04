'use client';

import { FormEvent, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight, CalendarDays, Loader2, Scissors } from 'lucide-react';
import { FluxoRealLogo } from '@/components/brand/fluxo-real-logo';

function parseBookingLink(value: string): { slug: string; query: string } | null {
  const input = value.trim();
  if (!input) return null;

  let slug = input;
  let search = '';
  if (/^https?:\/\//i.test(input)) {
    try {
      const parsed = new URL(input);
      const allowedHost = parsed.hostname === window.location.hostname
        || parsed.hostname === 'fluxoreal.net.br'
        || parsed.hostname === 'www.fluxoreal.net.br';
      if (!allowedHost) return null;
      const match = parsed.pathname.match(/^\/agendar\/([a-z0-9][a-z0-9-]{0,62})\/?$/i);
      if (!match) return null;
      slug = match[1];
      const allowedQuery = new URLSearchParams();
      const vip = parsed.searchParams.get('vip');
      if (vip && /^[a-z0-9-]{1,80}$/i.test(vip)) allowedQuery.set('vip', vip);
      if (parsed.searchParams.get('access') === 'vip') allowedQuery.set('access', 'vip');
      search = allowedQuery.toString();
    } catch {
      return null;
    }
  } else {
    slug = input.replace(/^\/?agendar\//i, '').replace(/\/$/, '');
  }

  if (!/^[a-z0-9][a-z0-9-]{0,62}$/i.test(slug)) return null;
  return { slug: slug.toLowerCase(), query: search ? `?${search}` : '' };
}

export default function ChooseBookingBusinessPage() {
  const router = useRouter();
  const [bookingLink, setBookingLink] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    const destination = parseBookingLink(bookingLink);
    if (!destination) {
      setError('Cole o link de agendamento enviado pela empresa ou informe o final do link.');
      return;
    }

    setLoading(true);
    try {
      const response = await fetch(`/api/booking/shop?slug=${encodeURIComponent(destination.slug)}`, { cache: 'no-store' });
      if (response.status === 404) {
        setError('Não encontramos essa empresa. Confira o link recebido e tente novamente.');
        setLoading(false);
        return;
      }
      if (!response.ok) throw new Error('booking_unavailable');
      router.push(`/agendar/${destination.slug}${destination.query}`);
    } catch {
      setError('Não foi possível validar o link agora. Tente novamente em instantes.');
      setLoading(false);
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-chumbo-950 px-4 py-12">
      <div className="w-full max-w-md">
        <section className="rounded-2xl border border-chumbo-700 bg-chumbo-900 p-7 shadow-card sm:p-8">
          <div className="text-center">
            <div className="mb-5 flex justify-center text-xl"><FluxoRealLogo /></div>
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-couro-600 text-white">
              <Scissors className="h-7 w-7" aria-hidden="true" />
            </div>
            <h1 className="font-display text-2xl font-extrabold text-white">Acesse o agendamento da empresa</h1>
            <p className="mt-3 text-sm leading-6 text-zinc-400">
              Cada barbearia ou salão tem seu próprio link. Use o endereço que a empresa compartilhou para abrir os serviços, horários e agendamentos corretos.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="mt-7 space-y-4">
            <label htmlFor="booking-link" className="block text-sm font-medium text-zinc-200">Link de agendamento</label>
            <input
              id="booking-link"
              type="text"
              autoComplete="url"
              value={bookingLink}
              onChange={(event) => setBookingLink(event.target.value)}
              placeholder="fluxoreal.net.br/agendar/nome-da-empresa"
              className="w-full rounded-lg border border-chumbo-700 bg-chumbo-950 px-3 py-3 text-sm text-zinc-100 placeholder:text-zinc-600 outline-none transition-colors focus:border-couro-500 focus:ring-1 focus:ring-couro-500"
            />
            {error && <p role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">{error}</p>}
            <button
              type="submit"
              disabled={loading || !bookingLink.trim()}
              className="flex min-h-12 w-full items-center justify-center gap-2 rounded-lg bg-couro-600 px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-couro-500 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading ? <><Loader2 className="h-4 w-4 animate-spin" /> Verificando link…</> : <><CalendarDays className="h-4 w-4" /> Abrir agendamento <ArrowRight className="h-4 w-4" /></>}
            </button>
          </form>

          <p className="mt-5 text-center text-xs leading-5 text-zinc-500">
            Não tem o link? Peça à empresa para enviar o link público de agendamento.
          </p>
        </section>
      </div>
    </main>
  );
}
