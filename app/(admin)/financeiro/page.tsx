'use client';

import { useEffect, useMemo, useState } from 'react';
import { AppShell } from '@/components/layout/app-shell';
import { getBookingStore, todayIso } from '@/lib/booking-store';
import { getTransactions, summarize, filterByPeriod, filterByProfessionalName } from '@/lib/financial-service';
import { PERIOD_LABELS, type FinancialPeriod, type FinancialTx } from '@/lib/service-types';
import { getBarbers, subscribeBarbers } from '@/lib/barber-service';
import { getSessionUser } from '@/lib/auth-service';
import { notifySuccess, notifyError } from '@/lib/notify';
import type { User } from '@/lib/auth-types';
import {
  Wallet,
  TrendingUp,
  HandCoins,
  ArrowDownRight,
  Scissors,
  CheckCircle2,
  Clock3,
  CalendarDays,
  ChevronDown,
  Users,
  Check,
  Download,
  Loader2,
} from 'lucide-react';
import {
  fetchTransactions,
  fetchAllTransactions,
  exportTransactionsToCSV,
  summarize as summarizeTx,
  type FinancialTransaction,
} from '@/lib/financial-transactions-service';

import { cn } from '@/lib/utils';

const PERIODS: FinancialPeriod[] = ['today', '7d', '14d', '28d', '90d', 'month'];

const PERIOD_DAYS: Record<FinancialPeriod, number> = {
  today: 0,
  '7d': 7,
  '14d': 14,
  '28d': 28,
  '90d': 90,
  month: 30,
};

export default function FinanceiroPage() {
  const [version, setVersion] = useState(0);
  const [period, setPeriod] = useState<FinancialPeriod>('90d');
  const [professional, setProfessional] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [barbers, setBarbers] = useState(() => [...getBarbers()]);
  const [dropdownOpen, setDropdownOpen] = useState(false);

  useEffect(() => {
    void getSessionUser().then(setUser);
  }, []);

  useEffect(() => {
    const store = getBookingStore();
    const unsubStore = store.subscribe(() => setVersion((v) => v + 1));
    const unsubBarbers = subscribeBarbers(() => setBarbers([...getBarbers()]));
    return () => {
      unsubStore();
      unsubBarbers();
    };
  }, []);

  const isStaff = user?.role === 'staff';

  // Staff always sees only their own commissions; default to their name.
  useEffect(() => {
    if (user?.role === 'staff' && user.professionalId) {
      const self = getBarbers().find((b) => b.id === user.professionalId);
      if (self) setProfessional(self.name.split(' ')[0]);
    }
  }, [user]);

  const allTxs = useMemo(() => {
    void version;
    return getTransactions(getBookingStore().getAppointments());
  }, [version]);

  const scoped = useMemo(() => {
    let txs = allTxs;
    if (isStaff && user?.professionalId) {
      txs = filterByProfessionalName(txs, professional);
    } else if (professional) {
      txs = filterByProfessionalName(txs, professional);
    }
    return txs;
  }, [allTxs, professional, isStaff, user]);

  const txs = useMemo(
    () => filterByPeriod(scoped, period, todayIso()),
    [scoped, period],
  );

  const summary = useMemo(() => summarize(txs), [txs]);

  const [dbTxs, setDbTxs] = useState<FinancialTransaction[]>([]);
  const [exporting, setExporting] = useState(false);

  // Load persisted financial transactions (default 90-day window).
  useEffect(() => {
    void fetchTransactions(PERIOD_DAYS[period] || 90).then((txs) => setDbTxs(txs));
  }, [period, version]);

  const handleExportCSV = async () => {
    setExporting(true);
    const allTxsData = await fetchAllTransactions();
    setExporting(false);
    if (allTxsData.length === 0) {
      notifyError('Sem dados', 'Não há transações para exportar.');
      return;
    }
    exportTransactionsToCSV(allTxsData);
    notifySuccess('Relatório gerado', `${allTxsData.length} transações exportadas.`);
  };

  const handleComplete = async (id: string) => {
    try {
      await getBookingStore().updateStatus(id, 'concluido');
    } catch {
      // store keeps local state consistent; realtime recovers the rest
    }
  };

  const professionalOptions = useMemo(() => {
    const names = new Set(allTxs.map((t) => t.professional));
    for (const b of barbers) names.add(b.name.split(' ')[0]);
    return Array.from(names).filter(Boolean).sort((a, b) => a.localeCompare(b));
  }, [allTxs, barbers]);

  const selectedLabel = professional ?? 'Todos os Profissionais';

  return (
    <AppShell>
      {/* Header */}
      <div className="mb-6 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
        <div>
          <div className="mb-1 flex items-center gap-2 text-sm text-zinc-400">
            <Wallet className="h-4 w-4" strokeWidth={1.75} />
            <span>{isStaff ? 'Minhas Comissões' : 'Extrato & Comissões'}</span>
          </div>
          <h1 className="font-display text-3xl font-800 text-white tracking-tight">
            {isStaff ? 'Financeiro — Colaborador' : 'Financeiro'}
          </h1>
          <p className="mt-1 text-sm text-zinc-400 max-w-md">
            {isStaff
              ? 'Seus atendimentos e o valor acumulado das suas comissões por período.'
              : 'Faturamento, comissões a pagar dos profissionais e lucro líquido da barbearia, atualizado em tempo real.'}
          </p>
        </div>
        {!isStaff && (
          <button
            onClick={() => void handleExportCSV()}
            disabled={exporting}
            className="inline-flex items-center gap-1.5 rounded-lg border border-chumbo-700 bg-chumbo-900 px-4 py-2.5 text-sm font-semibold text-zinc-200 transition-colors hover:border-couro-500 hover:text-white disabled:opacity-60 shrink-0"
          >
            {exporting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" strokeWidth={1.75} />}
            Gerar Relatório (.CSV)
          </button>
        )}
      </div>

      {/* Filters */}
      <div className="mb-5 flex flex-wrap items-center gap-2">
        {/* Professional dropdown */}
        {!isStaff && (
          <div className="relative">
            <button
              onClick={() => setDropdownOpen((v) => !v)}
              className="flex items-center gap-2 rounded-lg border border-chumbo-700 bg-chumbo-900 px-3 py-2 text-sm font-medium text-zinc-200 transition-colors hover:border-couro-500"
            >
              <Users className="h-4 w-4 text-couro-300" />
              {selectedLabel}
              <ChevronDown className={cn('h-4 w-4 text-zinc-500 transition-transform', dropdownOpen && 'rotate-180')} />
            </button>
            {dropdownOpen && (
              <>
                <div className="fixed inset-0 z-30" onClick={() => setDropdownOpen(false)} />
                <div className="absolute left-0 top-full z-40 mt-1 max-h-72 w-56 overflow-y-auto rounded-xl border border-chumbo-700 bg-chumbo-800 py-1 shadow-xl">
                  <button
                    onClick={() => {
                      setProfessional(null);
                      setDropdownOpen(false);
                    }}
                    className={cn(
                      'flex w-full items-center px-3 py-2 text-left text-sm transition-colors hover:bg-chumbo-700',
                      professional === null ? 'font-semibold text-couro-300' : 'text-zinc-300',
                    )}
                  >
                    Todos os Profissionais
                  </button>
                  {professionalOptions.map((name) => (
                    <button
                      key={name}
                      onClick={() => {
                        setProfessional(name);
                        setDropdownOpen(false);
                      }}
                      className={cn(
                        'flex w-full items-center px-3 py-2 text-left text-sm transition-colors hover:bg-chumbo-700',
                        professional === name ? 'font-semibold text-couro-300' : 'text-zinc-300',
                      )}
                    >
                      {name}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        )}

        {/* Period switcher */}
        <div className="flex flex-wrap gap-1.5">
          {PERIODS.map((p) => (
            <button
              key={p}
              onClick={() => setPeriod(p)}
              className={cn(
                'rounded-lg px-3 py-2 text-xs font-semibold transition-colors sm:text-sm',
                period === p
                  ? 'bg-couro-600 text-chumbo-950'
                  : 'border border-chumbo-700 bg-chumbo-900 text-zinc-400 hover:text-zinc-200',
              )}
            >
              {PERIOD_LABELS[p]}
            </button>
          ))}
        </div>
      </div>

      {/* Analysis cards */}
      <div className="mb-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <AnalysisCard
          icon={Clock3}
          label="A Receber / A Confirmar"
          value={summary.pendingRevenue}
          accent="text-amber-300"
          hint={`${summary.pendingCount} atendimento(s) aguardando pagamento no local`}
        />
        <AnalysisCard
          icon={CheckCircle2}
          label="Recebido no período"
          value={summary.completedRevenue}
          accent="text-emerald-400"
          hint={`${summary.completedCount} atendimento(s) concluído(s)`}
        />
        <AnalysisCard
          icon={HandCoins}
          label={isStaff ? 'Minhas Comissões' : 'Comissões (a pagar)'}
          value={summary.commissionsPayable}
          accent="text-couro-300"
          hint={isStaff ? 'Seu repasse no período' : 'Repasse aos profissionais'}
        />
      </div>
      {!isStaff && (
        <div className="mb-8 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <AnalysisCard
            icon={TrendingUp}
            label="Faturamento Bruto"
            value={summary.grossRevenue}
            accent="text-white"
            hint={`${summary.transactionCount} atendimento(s)`}
          />
          <AnalysisCard
            icon={ArrowDownRight}
            label="Lucro Líquido"
            value={summary.netProfit}
            accent="text-white"
            hint="Bruto menos comissões"
          />
        </div>
      )}

      {/* Transactions table */}
      <div className="overflow-hidden rounded-2xl border border-chumbo-700 bg-chumbo-900">
        <div className="flex items-center justify-between border-b border-chumbo-700 px-5 py-4">
          <h2 className="font-display text-lg font-700 text-white">
            {isStaff ? 'Meus Atendimentos' : 'Transações'}
          </h2>
          <span className="text-xs text-zinc-500">{txs.length} registro(s)</span>
        </div>

        {txs.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-center">
            <Scissors className="mb-3 h-10 w-10 text-zinc-600" strokeWidth={1.5} />
            <p className="text-sm text-zinc-400">Nenhuma transação neste período.</p>
          </div>
        ) : (
          <>
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-chumbo-700 text-[11px] uppercase tracking-wide text-zinc-500">
                    <th className="px-5 py-3 font-semibold">Cliente</th>
                    <th className="px-5 py-3 font-semibold">Serviço</th>
                    <th className="px-5 py-3 font-semibold">Profissional</th>
                    <th className="px-5 py-3 font-semibold text-right">Valor Total</th>
                    <th className="px-5 py-3 font-semibold text-right">% Comissão</th>
                    <th className="px-5 py-3 font-semibold text-right">Repasse</th>
                    <th className="px-5 py-3 font-semibold">Situação</th>
                  </tr>
                </thead>
                <tbody>
                  {txs.map((t) => (
                    <TxRow key={t.id} tx={t} onComplete={handleComplete} />
                  ))}
                </tbody>
              </table>
            </div>
            <div className="md:hidden divide-y divide-chumbo-700">
              {txs.map((t) => (
                <TxCard key={t.id} tx={t} onComplete={handleComplete} />
              ))}
            </div>
          </>
        )}
      </div>
    </AppShell>
  );
}

const STATUS_BADGE: Record<FinancialTx['status'], { label: string; className: string }> = {
  agendado: { label: 'A Receber / A Confirmar', className: 'bg-amber-500/15 text-amber-300' },
  confirmado: { label: 'A Receber / A Confirmar', className: 'bg-amber-500/15 text-amber-300' },
  concluido: { label: 'Recebido', className: 'bg-emerald-500/15 text-emerald-400' },
  cancelado: { label: 'Cancelado', className: 'bg-red-500/15 text-red-400' },
};

function CompleteButton({
  tx,
  onComplete,
  compact = false,
}: {
  tx: FinancialTx;
  onComplete: (id: string) => void;
  compact?: boolean;
}) {
  if (tx.status === 'concluido') {
    return (
      <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/15 px-2.5 py-1.5 text-[11px] font-bold text-emerald-400">
        <Check className="h-3 w-3" strokeWidth={2.5} />
        Pago
      </span>
    );
  }
  if (tx.status === 'cancelado') return null;
  return (
    <button
      onClick={() => onComplete(tx.id)}
      className={cn(
        'inline-flex items-center gap-1.5 rounded-lg bg-couro-600 px-3 py-1.5 text-[11px] font-bold text-chumbo-950 transition-colors hover:bg-couro-500',
        compact && 'px-2.5',
      )}
    >
      <Check className="h-3 w-3" strokeWidth={2.5} />
      Concluir Atendimento
    </button>
  );
}

function TxRow({ tx, onComplete }: { tx: FinancialTx; onComplete: (id: string) => void }) {
  return (
    <tr className="border-b border-chumbo-800 transition-colors last:border-0 hover:bg-chumbo-800/50">
      <td className="px-5 py-3.5">
        <p className="font-semibold text-zinc-100">{tx.client}</p>
        <p className="text-[11px] text-zinc-500 tnum">
          {tx.dateIso.split('-').reverse().join('/')} às {tx.time}
        </p>
      </td>
      <td className="px-5 py-3.5 text-zinc-300">{tx.service}</td>
      <td className="px-5 py-3.5 text-zinc-300">{tx.professional}</td>
      <td className="px-5 py-3.5 text-right font-bold text-zinc-100 tnum">R$ {tx.total},00</td>
      <td className="px-5 py-3.5 text-right text-zinc-300 tnum">{tx.commissionPct}%</td>
      <td className="px-5 py-3.5 text-right font-semibold text-couro-300 tnum">
        R$ {tx.commissionAmount},00
      </td>
      <td className="px-5 py-3.5">
        <div className="flex flex-col items-start gap-1.5">
          <span
            className={cn(
              'flex w-fit items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold',
              STATUS_BADGE[tx.status].className,
            )}
          >
            {STATUS_BADGE[tx.status].label}
          </span>
          <CompleteButton tx={tx} onComplete={onComplete} compact />
        </div>
      </td>
    </tr>
  );
}

function TxCard({ tx, onComplete }: { tx: FinancialTx; onComplete: (id: string) => void }) {
  return (
    <div className="px-4 py-3.5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-zinc-100">{tx.client}</p>
          <p className="truncate text-xs text-zinc-500">
            {tx.service} • {tx.professional}
          </p>
          <p className="mt-0.5 flex items-center gap-1 text-[11px] text-zinc-600 tnum">
            <CalendarDays className="h-3 w-3" />
            {tx.dateIso.split('-').reverse().join('/')} às {tx.time}
          </p>
          <span
            className={cn(
              'mt-1.5 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold',
              STATUS_BADGE[tx.status].className,
            )}
          >
            {STATUS_BADGE[tx.status].label}
          </span>
        </div>
        <div className="shrink-0 text-right">
          <p className="text-sm font-bold text-zinc-100 tnum">R$ {tx.total},00</p>
          <p className="text-[11px] font-semibold text-couro-300 tnum">com. R$ {tx.commissionAmount},00</p>
          <div className="mt-1.5 flex justify-end">
            <CompleteButton tx={tx} onComplete={onComplete} compact />
          </div>
        </div>
      </div>
    </div>
  );
}

function AnalysisCard({
  icon: Icon,
  label,
  value,
  accent,
  hint,
}: {
  icon: typeof Wallet;
  label: string;
  value: number;
  accent: string;
  hint: string;
}) {
  return (
    <div className="rounded-2xl border border-chumbo-700 bg-chumbo-900 p-5 animate-fade-in-up">
      <div className="flex items-center gap-2 text-zinc-400">
        <Icon className="h-4 w-4 text-couro-300" strokeWidth={1.75} />
        <span className="text-xs font-semibold uppercase tracking-wide">{label}</span>
      </div>
      <p className={cn('mt-2 font-display text-3xl font-800 tnum tracking-tight', accent)}>
        R$ {value.toLocaleString('pt-BR')},00
      </p>
      <p className="mt-1 text-[11px] text-zinc-500">{hint}</p>
    </div>
  );
}
