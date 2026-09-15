'use client';

import { useEffect, useMemo, useState } from 'react';
import { AppShell } from '@/components/layout/app-shell';
import {
  Users,
  Search,
  Calendar,
  TrendingUp,
  Crown,
  MessageCircle,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { todayIso, getBookingStore } from '@/lib/booking-store';
import {
  buildAppointmentReminder,
  buildReturnReminder,
  filterClients,
  findNextAppointment,
  formatPhoneDisplay,
  loadClientVipFlags,
  setClientVip,
  subscribeClients,
  whatsappDeepLink,
} from '@/lib/client-service';
import { getShopSettings, subscribeShopSettings } from '@/lib/settings-service';
import { EmptyState } from '@/components/ui/empty-state';
import { TableRowsSkeleton } from '@/components/ui/skeletons';
import { notifySuccess } from '@/lib/notify';
import type { ClientCrmRecord, ClientFilter } from '@/lib/client-types';

const FILTERS: Array<{ id: ClientFilter; label: string }> = [
  { id: 'all', label: 'Todos' },
  { id: 'vip', label: 'Clientes VIP' },
  { id: 'inactive', label: 'Inativos (+30 dias)' },
];

function openReminder(phoneDigits: string, message: string) {
  window.open(whatsappDeepLink(phoneDigits, message), '_blank', 'noopener');
}

function initialsOf(name: string): string {
  return (
    name
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((n) => n[0]?.toUpperCase())
      .join('') || '?'
  );
}

function lastVisitLabel(iso: string | null): string {
  if (!iso) return 'Sem registro';
  const [, mm, dd] = iso.split('-');
  return `${dd}/${mm}`;
}

export default function ClientesPage() {
  const [clients, setClients] = useState<ClientCrmRecord[]>([]);
  const [version, setVersion] = useState(0);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<ClientFilter>('all');
  const [shopName, setShopName] = useState('Barbearia Navalha');

  useEffect(() => {
    setShopName(getShopSettings().name);
    return subscribeShopSettings(() => setShopName(getShopSettings().name));
  }, []);

  useEffect(() => subscribeClients(() => setVersion((v) => v + 1)), []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const merged = await loadClientVipFlags();
      if (!cancelled) {
        setClients(merged);
        setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [version]);

  const stats = useMemo(() => {
    const cutoff = new Date(`${todayIso()}T12:00:00`);
    cutoff.setDate(cutoff.getDate() - 30);
    const cutoffIso = cutoff.toISOString().slice(0, 10);
    return {
      total: clients.length,
      vip: clients.filter((c) => c.isVip).length,
      inactive: clients.filter((c) => !c.lastVisitIso || c.lastVisitIso < cutoffIso).length,
      ltv: clients.reduce((sum, c) => sum + c.totalSpent, 0),
    };
  }, [clients]);

  const visible = useMemo(() => {
    const base = filterClients(clients, filter);
    const q = query.trim().toLowerCase();
    if (!q) return base;
    const qDigits = q.replace(/\D/g, '');
    return base.filter(
      (c) => c.name.toLowerCase().includes(q) || (qDigits && c.phoneDigits.includes(qDigits)),
    );
  }, [clients, filter, query]);

  const toggleVip = async (client: ClientCrmRecord) => {
    const next = !client.isVip;
    setClients((prev) =>
      prev.map((c) => (c.phoneDigits === client.phoneDigits ? { ...c, isVip: next } : c)),
    );
    await setClientVip({ ...client, isVip: next });
    notifySuccess(
      next ? `${client.name} marcado como VIP.` : `${client.name} saiu da lista VIP.`,
    );
  };

  return (
    <AppShell>
      <div className="mb-6">
        <div className="mb-1 flex items-center gap-2 text-sm text-zinc-400">
          <Users className="h-4 w-4" strokeWidth={1.75} />
          <span>CRM & Clientes VIP</span>
        </div>
        <h1 className="font-display text-3xl font-800 text-white tracking-tight">Clientes</h1>
        <p className="mt-1 max-w-md text-sm text-zinc-400">
          Base de clientes com visitas, valor total gasto, status VIP e lembretes de
          WhatsApp em um clique.
        </p>
      </div>

      <div className="mb-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
        <div className="rounded-2xl border border-chumbo-700 bg-chumbo-900 p-5 animate-fade-in-up">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-zinc-400">
              Total de Clientes
            </span>
            <Users className="h-5 w-5 text-couro-300" strokeWidth={1.75} />
          </div>
          <p className="mt-2 font-display text-3xl font-700 text-white tnum">{stats.total}</p>
        </div>
        <div className="rounded-2xl border border-chumbo-700 bg-chumbo-900 p-5 animate-fade-in-up">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-zinc-400">
              Clientes VIP
            </span>
            <Crown className="h-5 w-5 text-couro-300" strokeWidth={1.75} />
          </div>
          <p className="mt-2 font-display text-3xl font-700 text-white tnum">{stats.vip}</p>
        </div>
        <div className="rounded-2xl border border-chumbo-700 bg-chumbo-900 p-5 animate-fade-in-up">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-zinc-400">
              Inativos (30d)
            </span>
            <Calendar className="h-5 w-5 text-couro-300" strokeWidth={1.75} />
          </div>
          <p className="mt-2 font-display text-3xl font-700 text-white tnum">{stats.inactive}</p>
        </div>
        <div className="rounded-2xl border border-chumbo-700 bg-chumbo-900 p-5 animate-fade-in-up">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-zinc-400">
              LTV Acumulado
            </span>
            <TrendingUp className="h-5 w-5 text-couro-300" strokeWidth={1.75} />
          </div>
          <p className="mt-2 font-display text-3xl font-700 text-white tnum">
            R$ {stats.ltv.toLocaleString('pt-BR')}
          </p>
        </div>
      </div>

      <div className="mb-5 flex flex-col gap-3 sm:flex-row">
        <div className="relative max-w-sm flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar por nome ou telefone..."
            className="w-full rounded-lg border border-chumbo-700 bg-chumbo-800 py-2.5 pl-9 pr-3 text-sm text-zinc-200 placeholder:text-zinc-500 outline-none transition-colors focus:border-couro-500 focus:ring-1 focus:ring-couro-500"
          />
        </div>
        <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-chumbo">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              onClick={() => setFilter(f.id)}
              className={cn(
                'shrink-0 rounded-lg px-4 py-2 text-sm font-medium transition-colors',
                filter === f.id
                  ? 'bg-couro-600 text-white'
                  : 'border border-chumbo-700 bg-chumbo-800 text-zinc-400 hover:text-zinc-200'
              )}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-chumbo-700 bg-chumbo-900 animate-fade-in-up">
        <div className="hidden overflow-x-auto lg:block">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-chumbo-700 text-[11px] uppercase tracking-wide text-zinc-500">
                <th className="px-5 py-3 font-semibold">Cliente</th>
                <th className="px-5 py-3 font-semibold">WhatsApp</th>
                <th className="px-5 py-3 font-semibold text-right">Visitas</th>
                <th className="px-5 py-3 font-semibold text-right">Total Gasto (LTV)</th>
                <th className="px-5 py-3 font-semibold">Última Visita</th>
                <th className="px-5 py-3 font-semibold">Status</th>
                <th className="px-5 py-3 font-semibold text-right">Ações</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((client) => (
                <ClientRow
                  key={client.phoneDigits}
                  client={client}
                  shopName={shopName}
                  onToggleVip={() => toggleVip(client)}
                />
              ))}
            </tbody>
          </table>
        </div>

        <div className="divide-y divide-chumbo-700 lg:hidden">
          {visible.map((client) => (
            <ClientCard
              key={client.phoneDigits}
              client={client}
              shopName={shopName}
              onToggleVip={() => toggleVip(client)}
            />
          ))}
        </div>

        {visible.length === 0 &&
          (clients.length === 0 ? (
            <EmptyState
              icon={Users}
              title="Sua base de clientes está vazia."
              description="Clientes serão adicionados automaticamente a cada novo agendamento."
            />
          ) : (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <Users className="mb-3 h-10 w-10 text-zinc-600" strokeWidth={1.5} />
              <p className="text-sm text-zinc-400">
                Nenhum cliente encontrado para os filtros atuais.
              </p>
            </div>
          ))}
      </div>
    </AppShell>
  );
}

type RowProps = {
  client: ClientCrmRecord;
  shopName: string;
  onToggleVip: () => void;
};

function useNextAppointment(phoneDigits: string) {
  const [version, setVersion] = useState(0);
  useEffect(() => subscribeClients(() => setVersion((v) => v + 1)), []);
  void version;
  return findNextAppointment(getBookingStore().getAppointments(), phoneDigits);
}

function reminderMessage(
  client: ClientCrmRecord,
  shopName: string,
  nextApt: ReturnType<typeof findNextAppointment>,
): string {
  if (nextApt) {
    return buildAppointmentReminder({
      clientName: client.name,
      shopName,
      dateIso: nextApt.dateIso,
      time: nextApt.time,
      professional: nextApt.professional,
    });
  }
  return buildReturnReminder({ clientName: client.name, shopName });
}

function ClientRow({ client, shopName, onToggleVip }: RowProps) {
  const nextApt = useNextAppointment(client.phoneDigits);

  const handleReminder = () => {
    openReminder(client.phoneDigits, reminderMessage(client, shopName, nextApt));
  };

  return (
    <tr className="border-b border-chumbo-800 transition-colors last:border-0 hover:bg-chumbo-800/50">
      <td className="px-5 py-3.5">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-couro-600/20 text-xs font-bold text-couro-300">
            {initialsOf(client.name)}
          </div>
          <div className="min-w-0">
            <p className="truncate font-semibold text-zinc-100">{client.name}</p>
            <p className="text-[11px] text-zinc-500">{lastVisitLabel(client.lastVisitIso)}</p>
          </div>
        </div>
      </td>
      <td className="px-5 py-3.5 tnum text-zinc-300">{formatPhoneDisplay(client.phone)}</td>
      <td className="px-5 py-3.5 text-right font-semibold text-zinc-100 tnum">{client.visits}</td>
      <td className="px-5 py-3.5 text-right font-bold text-zinc-100 tnum">
        R$ {client.totalSpent.toLocaleString('pt-BR')}
      </td>
      <td className="px-5 py-3.5 tnum text-zinc-300">{lastVisitLabel(client.lastVisitIso)}</td>
      <td className="px-5 py-3.5">
        <button
          onClick={onToggleVip}
          title={client.isVip ? 'Remover status VIP' : 'Marcar como VIP'}
          className={cn(
            'inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide transition-colors',
            client.isVip
              ? 'bg-couro-600 text-white hover:bg-couro-700'
              : 'border border-chumbo-700 text-zinc-400 hover:border-couro-500 hover:text-zinc-200'
          )}
        >
          <Crown className="h-3 w-3" />
          {client.isVip ? 'VIP' : 'Comum'}
        </button>
      </td>
      <td className="px-5 py-3.5 text-right">
        <button
          onClick={handleReminder}
          title={nextApt ? 'Enviar lembrete do próximo horário' : 'Enviar mensagem de reativação'}
          className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-400 transition-colors hover:bg-emerald-500/20"
        >
          <MessageCircle className="h-3.5 w-3.5" />
          {nextApt ? 'Lembrete' : 'Reativar'}
        </button>
      </td>
    </tr>
  );
}

function ClientCard({ client, shopName, onToggleVip }: RowProps) {
  const nextApt = useNextAppointment(client.phoneDigits);

  const handleReminder = () => {
    openReminder(client.phoneDigits, reminderMessage(client, shopName, nextApt));
  };

  return (
    <div className="px-4 py-3.5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <p className="truncate text-sm font-semibold text-zinc-100">{client.name}</p>
            {client.isVip && (
              <span className="inline-flex items-center gap-1 rounded-full bg-couro-600 px-1.5 py-0.5 text-[9px] font-bold text-white">
                <Crown className="h-2.5 w-2.5" /> VIP
              </span>
            )}
          </div>
          <p className="mt-0.5 text-xs text-zinc-500 tnum">{formatPhoneDisplay(client.phone)}</p>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-zinc-500">
            <span className="tnum">{client.visits} visitas</span>
            <span className="tnum">R$ {client.totalSpent.toLocaleString('pt-BR')}</span>
            <span className="tnum">Últ.: {lastVisitLabel(client.lastVisitIso)}</span>
          </div>
          {nextApt && (
            <p className="mt-1 text-[11px] text-couro-300 tnum">
              Próximo: {nextApt.dateIso.split('-').reverse().join('/')} às {nextApt.time} •{' '}
              {nextApt.professional}
            </p>
          )}
        </div>
        <div className="flex shrink-0 flex-col gap-1.5">
          <button
            onClick={onToggleVip}
            className={cn(
              'inline-flex items-center justify-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition-colors',
              client.isVip
                ? 'bg-couro-600 text-white hover:bg-couro-700'
                : 'border border-chumbo-700 text-zinc-400 hover:text-zinc-200'
            )}
          >
            <Crown className="h-3 w-3" />
            {client.isVip ? 'VIP' : 'Comum'}
          </button>
          <button
            onClick={handleReminder}
            className="inline-flex items-center justify-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-400 transition-colors hover:bg-emerald-500/20"
          >
            <MessageCircle className="h-3 w-3" />
            WhatsApp
          </button>
        </div>
      </div>
    </div>
  );
}
