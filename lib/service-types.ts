import type { Service } from '@/lib/services-data';

export type BarberService = Service & {
  active: boolean;
  onlineBookingEnabled: boolean;
  commissionPct: number;
};

export type ServiceFormValues = {
  title: string;
  description: string;
  durationMinutes: number;
  price: number;
  commissionPct: number;
  category: string;
  image?: string;
  active: boolean;
  onlineBookingEnabled: boolean;
};

export type FinancialPeriod = 'today' | '7d' | '14d' | '28d' | '90d' | 'month';

export const PERIOD_LABELS: Record<FinancialPeriod, string> = {
  today: 'Hoje',
  '7d': '7 dias',
  '14d': '14 dias',
  '28d': '28 dias',
  '90d': '90 dias',
  month: 'Mês Atual',
};

export type FinancialTx = {
  id: string;
  client: string;
  service: string;
  professional: string;
  professionalId: string;
  total: number;
  commissionPct: number;
  commissionAmount: number;
  paymentMethod: string;
  status: 'agendado' | 'confirmado' | 'concluido' | 'cancelado';
  dateIso: string;
  time: string;
};
