'use client';

import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { getBookingStore, type AdminAppointment, type FinancialSnapshot } from '@/lib/booking-store';
import { todayIso } from '@/lib/booking-store';

export function useAdminDashboard() {
  const store = getBookingStore();

  useEffect(() => {
    store.connectRealtime();
  }, [store]);

  const appointments = useSyncExternalStore(
    (cb) => store.subscribe(cb),
    () => store.getAppointments(),
    () => store.getAppointments(),
  );

  const financials = useSyncExternalStore(
    (cb) => store.subscribe(cb),
    () => store.getFinancials(),
    () => store.getFinancials(),
  );

  const today = todayIso();

  const todayAppointments = useMemo(
    () => appointments.filter((a) => a.dateIso === today),
    [appointments, today],
  );

  const upcomingAppointments = useMemo(
    () =>
      appointments
        .filter((a) => a.dateIso >= today && (a.status === 'agendado' || a.status === 'confirmado'))
        .sort((a, b) => a.dateIso.localeCompare(b.dateIso) || a.time.localeCompare(b.time))
        .slice(0, 6),
    [appointments, today],
  );

  const realtimeConnected = useSyncExternalStore(
    (cb) => store.subscribe(cb),
    () => store.getLoaded(),
    () => store.getLoaded(),
  );

  return {
    appointments,
    todayAppointments,
    upcomingAppointments,
    financials,
    realtimeConnected,
    loading: !store.getLoaded(),
    dailyRevenue: financials.dailyRevenue,
    appointmentsCount: financials.appointmentsToday,
    avgTicket: financials.avgTicket,
    profit: financials.profit,
  };
}

export type { AdminAppointment, FinancialSnapshot };
