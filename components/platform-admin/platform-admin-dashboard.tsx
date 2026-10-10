'use client';

import { useCallback, useEffect, useState } from 'react';
import { Building2, CircleDollarSign, CreditCard, Loader2, RefreshCw, ShieldCheck, UserCheck, Users } from 'lucide-react';
import { signOutUser } from '@/lib/auth-service';

type Company = {
  id: string;
  name: string;
  slug: string;
  created_at: string;
  billing_required: boolean;
  subscription_status: string | null;
  plan_id: string | null;
  current_period_end: string | null;
};
type PendingUser = {
  id: string;
  name: string;
  email: string;
  role: string;
  created_at: string;
  barbershop_name: string | null;
};
type DashboardData = {
  stats: {
    companies: number;
    pending_users: number;
    billing_enabled_companies: number;
    subscriptions: number;
    active_subscriptions: number;
    operational_cashflow_month: number;
  };
  cashflow_months: { month: string; amount: number }[];
  companies: Company[];
  pending_users: PendingUser[];
  billing_live: boolean;
};

const currency = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const shortDate = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' });
const monthDate = new Intl.DateTimeFormat('pt-BR', { month: 'short', year: '2-digit' });

function statusLabel(company: Company): string {
  if (!company.billing_required) return 'Cobrança desativada';
  if (!company.subscription_status) return 'Sem assinatura';
  const labels: Record<string, string> = {
    active: 'Ativa', trialing: 'Teste', past_due: 'Pagamento pendente', canceled: 'Cancelada', unpaid: 'Não paga', incomplete: 'Incompleta',
  };
  return labels[company.subscription_status] ?? company.subscription_status;
}

function StatCard({ title, value, note, icon: Icon }: { title: string; value: string; note: string; icon: typeof Building2 }) {
  return (
    <section className="rounded-2xl border border-chumbo-700 bg-chumbo-900 p-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-sm text-zinc-400">{title}</p>
          <p className="mt-2 text-2xl font-semibold text-white">{value}</p>
          <p className="mt-1 text-xs text-zinc-500">{note}</p>
        </div>
        <span className="rounded-lg bg-couro-500/10 p-2 text-couro-300"><Icon className="h-5 w-5" /></span>
      </div>
    </section>
  );
}

export function PlatformAdminDashboard() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyUser, setBusyUser] = useState<string | null>(null);
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await fetch('/api/platform-admin', { cache: 'no-store' });
      const result = await response.json() as DashboardData & { error?: string };
      if (!response.ok) throw new Error(result.error || 'Não foi possível carregar a plataforma.');
      setData(result);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível carregar a plataforma.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const approve = async (userId: string) => {
    setBusyUser(userId);
    setError('');
    setNotice('');
    try {
      const response = await fetch('/api/platform-admin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'approve_user', userId }),
      });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error || 'Aprovação recusada.');
      setNotice('Acesso aprovado. A alteração foi registrada no histórico administrativo.');
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível aprovar o usuário.');
    } finally {
      setBusyUser(null);
    }
  };

  const logout = async () => {
    await signOutUser();
    window.location.assign('/login');
  };

  return (
    <main className="min-h-screen bg-chumbo-950 px-4 py-8 text-zinc-100 sm:px-8">
      <div className="mx-auto max-w-7xl">
        <header className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="mb-2 inline-flex items-center gap-2 rounded-full border border-couro-500/30 bg-couro-500/10 px-3 py-1 text-xs font-medium text-couro-300">
              <ShieldCheck className="h-4 w-4" /> Administração da plataforma
            </div>
            <h1 className="text-3xl font-semibold tracking-tight text-white">Fluxo Real — Sistema</h1>
            <p className="mt-1 text-sm text-zinc-400">Visão global das empresas, acessos e assinaturas.</p>
          </div>
          <div className="flex gap-2">
            <button onClick={() => void load()} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-chumbo-700 px-3 py-2 text-sm transition-colors hover:bg-chumbo-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-couro-300" disabled={loading}>
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /> Atualizar
            </button>
            <button onClick={() => void logout()} className="min-h-11 rounded-xl border border-chumbo-700 px-4 py-2 text-sm transition-colors hover:bg-chumbo-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-couro-300">Sair</button>
          </div>
        </header>

        {error && <p role="alert" className="mb-5 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-200">{error}</p>}
        {notice && <p role="status" className="mb-5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200">{notice}</p>}

        {loading && !data ? (
          <div className="flex min-h-64 items-center justify-center text-zinc-400"><Loader2 className="mr-2 h-5 w-5 animate-spin" />Carregando dados protegidos…</div>
        ) : data ? (
          <>
            <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <StatCard title="Empresas cadastradas" value={String(data.stats.companies)} note="Total de unidades na plataforma" icon={Building2} />
              <StatCard title="Acessos aguardando" value={String(data.stats.pending_users)} note="Usuários pendentes de aprovação" icon={Users} />
              <StatCard title="Movimento operacional no mês" value={currency.format(Number(data.stats.operational_cashflow_month || 0))} note="Lançamentos registrados pelas empresas" icon={CircleDollarSign} />
              <StatCard title="Assinaturas ativas" value={`${data.stats.active_subscriptions} / ${data.stats.subscriptions}`} note={`${data.stats.billing_enabled_companies} empresas com cobrança exigida`} icon={CreditCard} />
            </section>

            <div className="mt-6 grid gap-6 xl:grid-cols-[1.3fr_0.7fr]">
              <section className="rounded-2xl border border-chumbo-700 bg-chumbo-900 p-5">
                <div className="mb-4 flex items-center justify-between gap-4">
                  <div><h2 className="text-lg font-semibold text-white">Empresas</h2><p className="text-sm text-zinc-400">Situação inicial de cada conta e assinatura.</p></div>
                  <Building2 className="h-5 w-5 text-zinc-500" />
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[620px] text-left text-sm">
                    <thead className="border-b border-chumbo-700 text-xs uppercase text-zinc-500"><tr><th className="py-3 pr-3">Empresa</th><th className="py-3 pr-3">Cadastro</th><th className="py-3 pr-3">Plano</th><th className="py-3">Status</th></tr></thead>
                    <tbody className="divide-y divide-chumbo-700">
                      {data.companies.map((company) => <tr key={company.id}>
                        <td className="py-3 pr-3"><p className="font-medium text-white">{company.name}</p><p className="text-xs text-zinc-500">/agendar/{company.slug}</p></td>
                        <td className="py-3 pr-3 text-zinc-300">{shortDate.format(new Date(company.created_at))}</td>
                        <td className="py-3 pr-3 text-zinc-300">{company.plan_id ?? '—'}</td>
                        <td className="py-3"><span className="rounded-full bg-chumbo-800 px-2.5 py-1 text-xs text-zinc-300">{statusLabel(company)}</span></td>
                      </tr>)}
                      {data.companies.length === 0 && <tr><td colSpan={4} className="py-8 text-center text-zinc-500">Nenhuma empresa cadastrada.</td></tr>}
                    </tbody>
                  </table>
                </div>
              </section>

              <section className="rounded-2xl border border-chumbo-700 bg-chumbo-900 p-5">
                <div className="mb-4 flex items-center justify-between"><div><h2 className="text-lg font-semibold text-white">Acessos pendentes</h2><p className="text-sm text-zinc-400">A aprovação libera o acesso da conta.</p></div><UserCheck className="h-5 w-5 text-zinc-500" /></div>
                <div className="space-y-3">
                  {data.pending_users.map((person) => <article key={person.id} className="rounded-xl border border-chumbo-700 bg-chumbo-800 p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0"><p className="truncate font-medium text-white">{person.name}</p><p className="truncate text-xs text-zinc-400">{person.email}</p><p className="mt-1 text-xs text-zinc-500">{person.role === 'owner' ? 'Proprietário' : person.role === 'staff' ? 'Profissional' : 'Cliente'}{person.barbershop_name ? ` · ${person.barbershop_name}` : ''}</p></div>
                      <button onClick={() => void approve(person.id)} disabled={busyUser === person.id} className="inline-flex shrink-0 items-center gap-2 rounded-md bg-couro-500 px-3 py-2 text-xs font-semibold text-zinc-950 hover:bg-couro-300 disabled:opacity-60">
                        {busyUser === person.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <UserCheck className="h-3.5 w-3.5" />} Aprovar
                      </button>
                    </div>
                  </article>)}
                  {data.pending_users.length === 0 && <p className="rounded-lg border border-dashed border-chumbo-700 px-4 py-8 text-center text-sm text-zinc-500">Não há contas aguardando aprovação.</p>}
                </div>
              </section>
            </div>

            <section className="mt-6 rounded-2xl border border-chumbo-700 bg-chumbo-900 p-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div><h2 className="text-lg font-semibold text-white">Fluxo registrado pelas empresas</h2><p className="text-sm text-zinc-400">Valores somados dos lançamentos operacionais no Supabase.</p></div>
                <span className="rounded-full border border-couro-500/30 bg-couro-500/10 px-3 py-1 text-xs font-medium text-couro-300">{data.billing_live ? 'Cobrança SaaS ativa' : 'Cobrança SaaS desativada'}</span>
              </div>
              <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                {data.cashflow_months.map((point) => {
                  const amount = Number(point.amount || 0);
                  const max = Math.max(...data.cashflow_months.map((p) => Math.abs(Number(p.amount || 0))), 1);
                  return <div key={point.month} className="rounded-lg bg-chumbo-950 p-3">
                    <p className="text-xs capitalize text-zinc-500">{monthDate.format(new Date(point.month))}</p>
                    <div className="mt-3 h-1.5 rounded-full bg-chumbo-800"><div className="h-1.5 rounded-full bg-couro-300" style={{ width: `${Math.max(amount === 0 ? 0 : 4, Math.min(100, Math.abs(amount) / max * 100))}%` }} /></div>
                    <p className="mt-2 text-sm font-medium text-white">{currency.format(amount)}</p>
                  </div>;
                })}
              </div>
              <p className="mt-4 text-xs text-zinc-500">Este indicador é o movimento financeiro inserido pelas barbearias; não representa receita de assinatura do Fluxo Real. As cobranças e assinaturas pagas seguem desativadas.</p>
            </section>
          </>
        ) : null}
      </div>
    </main>
  );
}
