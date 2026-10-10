'use client';

import Link from 'next/link';
import { AppShell } from '@/components/layout/app-shell';
import { MetricCard } from '@/components/dashboard/metric-card';
import { MovementChart } from '@/components/dashboard/movement-chart';
import { RecentAppointments } from '@/components/dashboard/recent-appointments';
import { TopBarbers } from '@/components/dashboard/top-barbers';
import { OnboardingWidget } from '@/components/dashboard/onboarding-widget';
import { useAdminDashboard } from '@/hooks/use-admin-dashboard';
import { MetricCardSkeleton, ListRowSkeleton } from '@/components/ui/skeletons';
import { DashboardEmptyState } from '@/components/dashboard/dashboard-empty-state';
import { USE_MOCK_DATA } from '@/lib/config';
import { FlaskConical, DollarSign, Receipt, Check, CalendarDays, ArrowRight } from 'lucide-react';

export function AdminDashboard() {
  const { todayAppointments, upcomingAppointments, loading } = useAdminDashboard();
  const activeToday = todayAppointments.filter((appointment) => appointment.status !== 'cancelado');
  const expectedValue = activeToday.reduce((total, appointment) => total + appointment.price, 0);
  const averageBooking = activeToday.length ? expectedValue / activeToday.length : 0;
  const completedToday = todayAppointments.filter((appointment) => appointment.status === 'concluido').length;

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

      <div className="mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="mb-1 flex items-center gap-2 text-sm text-zinc-400">
            <CalendarDays className="h-4 w-4" strokeWidth={1.75} />
            <span>{loading ? 'Carregando agenda…' : 'Visão da agenda de hoje'}</span>
          </div>
          <h1 className="font-display text-3xl font-extrabold tracking-tight text-white">
            Painel da empresa
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href="/agenda"
            className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-couro-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-couro-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-couro-300 focus-visible:ring-offset-2 focus-visible:ring-offset-chumbo-900"
          >
            Ver agenda <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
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
              label="Valor previsto na agenda"
              value={formatBRL(expectedValue)}
              detail="Soma dos serviços agendados, sem cancelamentos."
              icon={DollarSign}
              accent
            />
            <MetricCard
              label="Ticket médio agendado"
              value={formatBRL(averageBooking)}
              detail="Média do valor dos horários ativos de hoje."
              icon={Receipt}
            />
            <MetricCard
              label="Agendamentos de hoje"
              value={String(activeToday.length)}
              detail="Horários ativos na agenda; cancelados ficam de fora."
              icon={CalendarDays}
            />
            <MetricCard
              label="Atendimentos concluídos"
              value={String(completedToday)}
              detail="Agendamentos marcados como concluídos hoje."
              icon={Check}
            />
          </>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 mb-6">
        <div className="lg:col-span-2">
          <MovementChart appointments={todayAppointments} />
        </div>
        <div className="lg:col-span-1">
          <TopBarbers />
        </div>
      </div>

      {loading ? (
        <div className="rounded-2xl border border-chumbo-700 bg-chumbo-800 p-5 shadow-card">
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

