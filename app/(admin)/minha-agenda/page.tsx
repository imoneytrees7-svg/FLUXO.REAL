'use client';

import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { AppShell } from '@/components/layout/app-shell';

type Professional = { id: string; name: string; email: string | null };
type Connection = { professional_id: string; google_email: string; connected_at: string };

export default function MinhaAgendaPage() {
  const params = useSearchParams();
  const [professionals, setProfessionals] = useState<Professional[]>([]);
  const [connections, setConnections] = useState<Connection[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [role, setRole] = useState<'owner' | 'staff'>('staff');
  const [syncNotice, setSyncNotice] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch('/api/calendar/connections', { cache: 'no-store' });
      if (!response.ok) throw new Error('Não foi possível consultar as conexões.');
      const result = await response.json() as { role: 'owner' | 'staff'; professionals: Professional[]; connections: Connection[] };
      setProfessionals(result.professionals);
      setConnections(result.connections);
      setRole(result.role);
      setError('');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível consultar as conexões.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const disconnect = async (professionalId: string) => {
    setLoading(true);
    try {
      const response = await fetch('/api/calendar/connections', {
        method: 'DELETE', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ professionalId }),
      });
      if (!response.ok) throw new Error('Não foi possível desconectar.');
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível desconectar.');
      setLoading(false);
    }
  };

  const retry = async () => {
    setLoading(true);
    try {
      const response = await fetch('/api/calendar/retry', { method: 'POST' });
      const result = await response.json();
      if (!response.ok) throw new Error(result?.error || 'Falha na sincronização.');
      setSyncNotice(`${result.synced} agendamento(s) sincronizado(s). ${result.pending} pendente(s).`);
      setError('');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Falha na sincronização.');
    } finally {
      setLoading(false);
    }
  };

  const status = params?.get('calendar');
  return (
    <AppShell>
      <div className="mx-auto max-w-2xl py-6">
        <h1 className="font-display text-3xl font-bold text-white">Google Agenda</h1>
        <p className="mt-2 text-sm text-zinc-400">
          Cada profissional autoriza sua própria conta Google para bloquear horários ocupados e receber agendamentos.
          O e-mail cadastrado para o profissional deve ser o mesmo da conta Google autorizada.
        </p>
        {status === 'conectado' && <p className="mt-4 rounded-lg bg-emerald-900 p-3 text-sm text-emerald-200">Agenda conectada. Novos agendamentos serão enviados ao Google.</p>}
        {status === 'conta-diferente' && <p className="mt-4 rounded-lg bg-amber-900 p-3 text-sm text-amber-100">A conta Google escolhida não corresponde ao e-mail do profissional. Atualize o cadastro ou escolha a conta correta.</p>}
        {status === 'erro' && <p className="mt-4 rounded-lg bg-red-900 p-3 text-sm text-red-100">A autorização não foi concluída. Confira a configuração do Google e tente novamente.</p>}
        {status === 'recusado' && <p className="mt-4 rounded-lg bg-amber-900 p-3 text-sm text-amber-100">O acesso à agenda não foi autorizado.</p>}
        {error && <p className="mt-4 rounded-lg bg-red-900 p-3 text-sm text-red-100">{error}</p>}
        {syncNotice && <p className="mt-4 rounded-lg bg-zinc-800 p-3 text-sm text-zinc-200">{syncNotice}</p>}
        {role === 'owner' && <button onClick={() => void retry()} disabled={loading}
          className="mt-4 rounded-lg border border-zinc-600 px-4 py-2 text-sm text-zinc-200 disabled:opacity-50">
          Sincronizar agendamentos pendentes
        </button>}
        {loading && <p className="mt-5 text-sm text-zinc-400">Carregando profissionais...</p>}
        {!loading && professionals.length === 0 && <p className="mt-5 text-sm text-zinc-400">Cadastre um profissional com e-mail para conectar sua agenda.</p>}
        <div className="mt-5 space-y-3">
          {professionals.map((professional) => {
            const connection = connections.find((item) => item.professional_id === professional.id);
            return (
              <div key={professional.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-700 bg-zinc-900 p-4">
                <div>
                  <p className="font-semibold text-white">{professional.name}</p>
                  <p className="text-xs text-zinc-400">{connection?.google_email || professional.email || 'E-mail não cadastrado'}</p>
                  <p className={connection ? 'text-xs text-emerald-400' : 'text-xs text-zinc-500'}>
                    {connection ? 'Conectado' : 'Desconectado'}
                  </p>
                </div>
                {connection ? (
                  <button onClick={() => void disconnect(professional.id)} disabled={loading}
                    className="rounded-lg border border-zinc-500 px-4 py-2 text-sm text-zinc-200 disabled:opacity-50">
                    Desconectar
                  </button>
                ) : (
                  <a href={`/api/calendar/connect?professionalId=${encodeURIComponent(professional.id)}`}
                    aria-disabled={!professional.email} className="rounded-lg bg-amber-600 px-4 py-2 text-sm font-semibold text-black">
                    Conectar Google
                  </a>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </AppShell>
  );
}
