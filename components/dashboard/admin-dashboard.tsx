'use client';

import { useState } from 'react';
import { AppShell } from '@/components/layout/app-shell';
import { MetricCard } from '@/components/dashboard/metric-card';
import { MovementChart } from '@/components/dashboard/movement-chart';
import { RecentAppointments } from '@/components/dashboard/recent-appointments';
import { TopBarbers } from '@/components/dashboard/top-barbers';
import { OnboardingWidget } from '@/components/dashboard/onboarding-widget';
import { ApprovalsWidget } from '@/components/dashboard/approvals-widget';
import { useAdminDashboard } from '@/hooks/use-admin-dashboard';
import { MetricCardSkeleton, ListRowSkeleton } from '@/components/ui/skeletons';
import { DashboardEmptyState } from '@/components/dashboard/dashboard-empty-state';
import { notifyInfo } from '@/lib/notify';
import { USE_MOCK_DATA } from '@/lib/config';
import { FlaskConical, DollarSign, Receipt, TrendingUp, Users, CalendarDays, ArrowUpRight } from 'lucide-react';

export function AdminDashboard() {
  const { financials, upcomingAppointments, appointmentsCount, dailyRevenue, avgTicket, profit, loading } = useAdminDashboard();
  const [period, setPeriod] = useState('Hoje');

  const formatBRL = (v: number) =>
    v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 0, maximumFractionDigits: 0 });

  return (
    <AppShell>
      {USE_MOCK_DATA && (
        <div className="mb-4 flex items-center gap-2 rounded-xl border border-couro-600/30 bg-couro-600/10 px-4 py-2.5 text-xs font-semibold text-couro-300">
          <FlaskConical className="h-4 w-4 shrink-0" />
          Modo demonstração — os dados de teste não são reais e não ficam salvos no banco de produção.
        </div>
      )}

      <ApprovalsWidget />
      <div className="mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-sm text-zinc-400 mb-1">
            <CalendarDays className="h-4 w-4" strokeWidth={1.75} />
            <span>Tempo real — sincronizado</span>
          </div>
          <h1 className="font-display text-3xl font-800 text-white tracking-tight">
            Dashboard Financeiro
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <select
            value={period}
            onChange={(e) => setPeriod(e.target.value)}
            className="rounded-lg border border-chumbo-700 bg-chumbo-800 px-3 py-2 text-sm text-zinc-200 outline-none focus:border-couro-500"
            aria-label="Período do dashboard"
          >
            <option>Hoje</option>
            <option>Últimos 7 dias</option>
            <option>Este mês</option>
          </select>
          <button
            onClick={() => {
              notifyInfo('Relatório em preparação', 'O relatório financeiro completo estará disponível na próxima atualização.');
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-couro-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-couro-700"
          >
            <ArrowUpRight className="h-4 w-4" />
            Relatório
          </button>
        </div>
      </div>

      <OnboardingWidget />

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-6">
        {loading ? (
          <>
            <MetricCardSkeleton />
            <MetricCardSkeleton />
            <MetricCardSkeleton />
            <MetricCardSkeleton />
          </>
        ) : (
          <>
            <MetricCard
              label="Faturamento do Dia"
              value={formatBRL(dailyRevenue)}
              delta={{ value: '12,5%', positive: true }}
              icon={DollarSign}
              accent
            />
            <MetricCard
              label="Ticket Médio"
              value={formatBRL(avgTicket)}
              delta={{ value: '4,2%', positive: true }}
              icon={Receipt}
            />
            <MetricCard
              label="Lucro Líquido"
              value={formatBRL(profit)}
              delta={{ value: '8,1%', positive: true }}
              icon={TrendingUp}
            />
            <MetricCard
              label="Agendamentos Hoje"
              value={String(appointmentsCount)}
              delta={{ value: '3,4%', positive: false }}
              icon={Users}
            />
          </>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 mb-6">
        <div className="lg:col-span-2">
          <MovementChart />
        </div>
        <div className="lg:col-span-1">
          <TopBarbers />
        </div>
      </div>

      {loading ? (
        <div className="rounded-2xl bg-white p-5 shadow-card">
          <ListRowSkeleton count={5} />
        </div>
      ) : upcomingAppointments.length === 0 ? (
        <DashboardEmptyState />
      ) : (
        <RecentAppointments appointments={upcomingAppointments} />
      )}
    </AppShell>
  );
}
