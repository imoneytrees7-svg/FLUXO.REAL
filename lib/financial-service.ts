import { supabase } from '@/lib/supabase';
import { getServices } from '@/lib/service-store';
import type { BarberService, FinancialPeriod, FinancialTx } from '@/lib/service-types';
import type { AdminAppointment } from '@/lib/booking-store';

export type FinancialSummary = {
  grossRevenue: number;
  commissionsPayable: number;
  netProfit: number;
  transactionCount: number;
  pendingRevenue: number;
  pendingCount: number;
  completedRevenue: number;
  completedCount: number;
};

export function computeCommission(
  price: number,
  commissionPct: number,
): number {
  return Math.round(price * commissionPct) / 100;
}

function appointmentToTx(a: AdminAppointment): FinancialTx {
  const pct = a.commissionPct ?? 50;
  return {
    id: a.id,
    client: a.client,
    service: a.service,
    professional: a.professional,
    professionalId: a.professionalId,
    total: a.price,
    commissionPct: pct,
    commissionAmount:
      a.commissionAmount ?? computeCommission(a.price, pct),
    paymentMethod: a.paymentMethod,
    status: a.status,
    dateIso: a.dateIso,
    time: a.time,
  };
}

export function getTransactions(
  appointments: AdminAppointment[],
): FinancialTx[] {
  return appointments
    .filter((a) => a.status !== 'cancelado')
    .map(appointmentToTx)
    .sort((a, b) =>
      a.dateIso === b.dateIso
        ? b.time.localeCompare(a.time)
        : b.dateIso.localeCompare(a.dateIso),
    );
}

export function summarize(txs: FinancialTx[]): FinancialSummary {
  const active = txs.filter((t) => t.status !== 'cancelado');
  const pending = active.filter((t) => t.status !== 'concluido');
  const completed = active.filter((t) => t.status === 'concluido');
  const grossRevenue = active.reduce((sum, t) => sum + t.total, 0);
  const commissionsPayable = active.reduce((sum, t) => sum + t.commissionAmount, 0);
  return {
    grossRevenue,
    commissionsPayable,
    netProfit: grossRevenue - commissionsPayable,
    transactionCount: active.length,
    pendingRevenue: pending.reduce((sum, t) => sum + t.total, 0),
    pendingCount: pending.length,
    completedRevenue: completed.reduce((sum, t) => sum + t.total, 0),
    completedCount: completed.length,
  };
}

export function filterByPeriod(
  txs: FinancialTx[],
  period: FinancialPeriod,
  todayIso: string,
): FinancialTx[] {
  const today = new Date(`${todayIso}T12:00:00`);

  if (period === 'today') {
    return txs.filter((t) => t.dateIso === todayIso);
  }

  if (period === 'month') {
    const monthPrefix = todayIso.slice(0, 7);
    return txs.filter((t) => t.dateIso.startsWith(monthPrefix));
  }

  const days = { '7d': 6, '14d': 13, '28d': 27, '90d': 89 }[period] ?? 6;
  const start = new Date(today);
  start.setDate(start.getDate() - days);

  return txs.filter((t) => {
    const d = new Date(`${t.dateIso}T12:00:00`);
    return d >= start && d <= today;
  });
}

export function filterByProfessionalName(
  txs: FinancialTx[],
  firstName: string | null,
): FinancialTx[] {
  if (!firstName) return txs;
  return txs.filter((t) => t.professional === firstName);
}

// Commission data for the professional chosen at booking time, captured as a
// snapshot so later catalog edits don't rewrite the commission already paid.
export function resolveCommissionForService(
  serviceId: string,
): { pct: number; amount: (price: number) => number } | null {
  const svc = getServices().find((s) => s.id === serviceId);
  if (!svc) return null;
  return { pct: svc.commissionPct, amount: (price) => computeCommission(price, svc.commissionPct) };
}

export async function saveCommissionSnapshot(params: {
  appointmentId: string;
  serviceId: string;
  price: number;
}): Promise<void> {
  const resolved = resolveCommissionForService(params.serviceId);
  if (!resolved) return;
  const amount = resolved.amount(params.price);
  await supabase
    .from('appointments')
    .update({ commission_pct: resolved.pct, commission_amount: amount })
    .eq('id', params.appointmentId)
    .then(() => undefined, () => undefined);
}

export type { BarberService };
