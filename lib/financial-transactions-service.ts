// Financial transactions service backed by the financial_transactions table.
// Replaces the in-memory-only financial calculations with real DB persistence.

import { supabase } from '@/lib/supabase';
import { USE_MOCK_DATA } from '@/lib/config';

export type PaymentMethod = 'pix' | 'cartao' | 'dinheiro' | 'local';
export type TransactionSource = 'agendamento_direto' | 'link_vip' | 'fila_de_espera';

export type FinancialTransaction = {
  id: string;
  bookingId: string | null;
  clientName: string;
  serviceTitle: string;
  professionalName: string;
  amount: number;
  paymentMethod: PaymentMethod;
  source: TransactionSource;
  createdAt: string;
};

export type FinancialSummary = {
  grossRevenue: number;
  transactionCount: number;
  pendingRevenue: number;
  pendingCount: number;
  completedRevenue: number;
  completedCount: number;
};

type TransactionRow = {
  id: string;
  booking_id: string | null;
  client_name: string;
  service_title: string;
  professional_name: string;
  amount: number;
  payment_method: string;
  source: string;
  created_at: string;
};

function mapRow(row: TransactionRow): FinancialTransaction {
  return {
    id: row.id,
    bookingId: row.booking_id,
    clientName: row.client_name,
    serviceTitle: row.service_title,
    professionalName: row.professional_name,
    amount: Number(row.amount),
    paymentMethod: (row.payment_method as PaymentMethod) ?? 'local',
    source: (row.source as TransactionSource) ?? 'agendamento_direto',
    createdAt: row.created_at,
  };
}

async function resolveShopId(): Promise<string | null> {
  const { data, error } = await supabase.rpc('get_my_barbershop');
  if (error || !data || data.length === 0) return null;
  return data[0].id as string;
}

/**
 * Records a financial transaction when a payment is confirmed.
 */
export async function recordTransaction(params: {
  bookingId?: string | null;
  clientName: string;
  serviceTitle: string;
  professionalName: string;
  amount: number;
  paymentMethod: PaymentMethod;
  source: TransactionSource;
}): Promise<FinancialTransaction | null> {
  const shopId = await resolveShopId();
  if (!shopId) return null;

  const { data, error } = await supabase
    .from('financial_transactions')
    .insert({
      barbershop_id: shopId,
      booking_id: params.bookingId ?? null,
      client_name: params.clientName,
      service_title: params.serviceTitle,
      professional_name: params.professionalName,
      amount: params.amount,
      payment_method: params.paymentMethod,
      source: params.source,
    })
    .select('id, booking_id, client_name, service_title, professional_name, amount, payment_method, source, created_at')
    .maybeSingle();

  if (error || !data) return null;
  return mapRow(data as TransactionRow);
}

/**
 * Fetches transactions within a date range (default: 90 days back).
 */
export async function fetchTransactions(daysBack = 90): Promise<FinancialTransaction[]> {
  const shopId = await resolveShopId();
  if (!shopId) return [];

  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - daysBack);
  const cutoffIso = cutoff.toISOString();

  const { data, error } = await supabase
    .from('financial_transactions')
    .select('id, booking_id, client_name, service_title, professional_name, amount, payment_method, source, created_at')
    .eq('barbershop_id', shopId)
    .gte('created_at', cutoffIso)
    .order('created_at', { ascending: false });

  if (error || !data) return [];
  return (data as TransactionRow[]).map(mapRow);
}

/**
 * Fetches ALL transactions since the shop was created (for CSV export).
 */
export async function fetchAllTransactions(): Promise<FinancialTransaction[]> {
  const shopId = await resolveShopId();
  if (!shopId) return [];

  const { data, error } = await supabase
    .from('financial_transactions')
    .select('id, booking_id, client_name, service_title, professional_name, amount, payment_method, source, created_at')
    .eq('barbershop_id', shopId)
    .order('created_at', { ascending: false });

  if (error || !data) return [];
  return (data as TransactionRow[]).map(mapRow);
}

export function summarize(transactions: FinancialTransaction[]): FinancialSummary {
  let grossRevenue = 0;
  let transactionCount = 0;
  for (const tx of transactions) {
    grossRevenue += tx.amount;
    transactionCount += 1;
  }
  return {
    grossRevenue,
    transactionCount,
    pendingRevenue: 0,
    pendingCount: 0,
    completedRevenue: grossRevenue,
    completedCount: transactionCount,
  };
}

/**
 * Converts transactions to CSV format and triggers a browser download.
 */
export function exportTransactionsToCSV(transactions: FinancialTransaction[]): void {
  const headers = ['Data', 'Cliente', 'Servico', 'Profissional', 'Valor', 'Forma de Pagamento', 'Origem'];
  const rows = transactions.map((tx) => {
    const date = new Date(tx.createdAt).toLocaleString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
    const sourceLabels: Record<TransactionSource, string> = {
      agendamento_direto: 'Agendamento Direto',
      link_vip: 'Link VIP',
      fila_de_espera: 'Fila de Espera',
    };
    const methodLabels: Record<PaymentMethod, string> = {
      pix: 'PIX',
      cartao: 'Cartao',
      dinheiro: 'Dinheiro',
      local: 'No Local',
    };
    return [
      escapeCSV(date),
      escapeCSV(tx.clientName),
      escapeCSV(tx.serviceTitle),
      escapeCSV(tx.professionalName),
      tx.amount.toFixed(2).replace('.', ','),
      escapeCSV(methodLabels[tx.paymentMethod] ?? tx.paymentMethod),
      escapeCSV(sourceLabels[tx.source] ?? tx.source),
    ];
  });

  const csv = [headers.join(';'), ...rows.map((r) => r.join(';'))].join('\n');
  const bom = '\uFEFF';
  const blob = new Blob([bom + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `fluxoreal-relatorio-${new Date().toISOString().split('T')[0]}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function escapeCSV(value: string): string {
  if (value.includes(';') || value.includes('"') || value.includes('\n')) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export { USE_MOCK_DATA };
