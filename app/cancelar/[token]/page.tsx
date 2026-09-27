'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';

type BookingView = {
  shop: string; professional: string; service: string; date: string; time: string;
  canceled: boolean; canCancel: boolean; noticeHours: number;
};

export default function CancelarPage() {
  const params = useParams();
  const token = typeof params.token === 'string' ? params.token : '';
  const [booking, setBooking] = useState<BookingView | null>(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!token) return;
    let active = true;
    fetch(`/api/booking/cancel?token=${encodeURIComponent(token)}`, { cache: 'no-store' })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Link inválido.');
        return data as BookingView;
      })
      .then((data) => { if (active) setBooking(data); })
      .catch((cause) => { if (active) setError(cause instanceof Error ? cause.message : 'Não foi possível consultar a reserva.'); });
    return () => { active = false; };
  }, [token]);

  async function cancel() {
    setSaving(true);
    setError('');
    try {
      const response = await fetch('/api/booking/cancel', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Não foi possível cancelar.');
      setBooking((current) => current && { ...current, canceled: true, canCancel: false });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível cancelar.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-chumbo-950 px-4 py-10 text-white">
      <div className="w-full max-w-md rounded-2xl border border-chumbo-700 bg-chumbo-900 p-6">
        <p className="text-sm font-semibold text-couro-300">Fluxo Real</p>
        <h1 className="mt-2 font-display text-2xl font-bold">Cancelar agendamento</h1>
        {!booking && !error && <p className="mt-5 text-sm text-zinc-300">Carregando reserva...</p>}
        {booking && (
          <>
            <dl className="mt-6 space-y-3 text-sm">
              <div><dt className="text-zinc-400">Barbearia</dt><dd>{booking.shop}</dd></div>
              <div><dt className="text-zinc-400">Serviço</dt><dd>{booking.service}</dd></div>
              <div><dt className="text-zinc-400">Profissional</dt><dd>{booking.professional}</dd></div>
              <div><dt className="text-zinc-400">Data e horário</dt><dd>{booking.date.split('-').reverse().join('/')} às {booking.time}</dd></div>
            </dl>
            {booking.canceled ? (
              <p className="mt-6 rounded-lg bg-emerald-500/15 p-3 text-sm text-emerald-300">Agendamento cancelado. O horário foi liberado.</p>
            ) : booking.canCancel ? (
              <>
                <p className="mt-5 text-sm text-zinc-300">O cancelamento online é permitido até {booking.noticeHours} horas antes do atendimento.</p>
                <button type="button" disabled={saving} onClick={() => void cancel()}
                  className="mt-4 w-full rounded-lg bg-red-600 px-4 py-3 text-sm font-semibold hover:bg-red-700 disabled:opacity-60">
                  {saving ? 'Cancelando...' : 'Confirmar cancelamento'}
                </button>
              </>
            ) : (
              <p className="mt-6 text-sm text-zinc-300">O prazo de {booking.noticeHours} horas para cancelar online terminou. Fale diretamente com a barbearia.</p>
            )}
          </>
        )}
        {error && <p role="alert" className="mt-5 rounded-lg bg-red-500/15 p-3 text-sm text-red-300">{error}</p>}
      </div>
    </main>
  );
}
