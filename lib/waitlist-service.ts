// Waitlist (fila de espera) service backed by the waitlist_entries table.

import { supabase } from '@/lib/supabase';
import type { PaymentMethod, TransactionSource } from '@/lib/financial-transactions-service';
import { recordTransaction } from '@/lib/financial-transactions-service';

export type WaitlistStatus = 'na_fila' | 'notificado' | 'concluido' | 'cancelado';

export type WaitlistEntry = {
  id: string;
  clientName: string;
  clientPhone: string;
  serviceTitle: string;
  professionalName: string | null;
  status: WaitlistStatus;
  paymentMethod: PaymentMethod | null;
  amount: number;
  position: number;
  notes: string;
  createdAt: string;
};

type WaitlistRow = {
  id: string;
  client_name: string;
  client_phone: string;
  service_title: string;
  professional_name: string | null;
  status: string;
  payment_method: string | null;
  amount: number;
  position: number;
  notes: string;
  created_at: string;
};

function mapRow(row: WaitlistRow): WaitlistEntry {
  return {
    id: row.id,
    clientName: row.client_name,
    clientPhone: row.client_phone,
    serviceTitle: row.service_title,
    professionalName: row.professional_name,
    status: (row.status as WaitlistStatus) ?? 'na_fila',
    paymentMethod: (row.payment_method as PaymentMethod) ?? null,
    amount: Number(row.amount),
    position: row.position,
    notes: row.notes ?? '',
    createdAt: row.created_at,
  };
}

async function resolveShopId(): Promise<string | null> {
  const { data, error } = await supabase.rpc('get_my_barbershop');
  if (error || !data || data.length === 0) return null;
  return data[0].id as string;
}

type Listener = () => void;
const listeners = new Set<Listener>();
let realtimeChannel: ReturnType<typeof supabase.channel> | null = null;
let cache: WaitlistEntry[] | null = null;

function notify() {
  listeners.forEach((l) => l());
}

export function subscribeWaitlist(listener: Listener): () => void {
  listeners.add(listener);
  void loadWaitlist();
  return () => {
    listeners.delete(listener);
  };
}

export async function loadWaitlist(): Promise<void> {
  const shopId = await resolveShopId();
  if (!shopId) return;

  const { data, error } = await supabase
    .from('waitlist_entries')
    .select('id, client_name, client_phone, service_title, professional_name, status, payment_method, amount, position, notes, created_at')
    .eq('barbershop_id', shopId)
    .order('position', { ascending: true });

  if (error || !data) return;

  const next = (data as WaitlistRow[]).map(mapRow);
  cache = next;
  notify();

  if (!realtimeChannel) {
    realtimeChannel = supabase
      .channel('waitlist-sync')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'waitlist_entries', filter: `barbershop_id=eq.${shopId}` },
        () => void loadWaitlist(),
      )
      .subscribe();
  }
}

export function getWaitlist(): WaitlistEntry[] {
  if (cache === null) {
    cache = [];
    void loadWaitlist();
  }
  return cache;
}

export async function addToWaitlist(params: {
  clientName: string;
  clientPhone: string;
  serviceTitle: string;
  professionalName?: string;
  amount?: number;
  notes?: string;
}): Promise<WaitlistEntry | null> {
  const shopId = await resolveShopId();
  if (!shopId) return null;

  const current = getWaitlist();
  const nextPosition = current.length > 0 ? Math.max(...current.map((e) => e.position)) + 1 : 1;

  const { data, error } = await supabase
    .from('waitlist_entries')
    .insert({
      barbershop_id: shopId,
      client_name: params.clientName,
      client_phone: params.clientPhone,
      service_title: params.serviceTitle,
      professional_name: params.professionalName ?? null,
      amount: params.amount ?? 0,
      position: nextPosition,
      status: 'na_fila',
      notes: params.notes ?? '',
    })
    .select('id, client_name, client_phone, service_title, professional_name, status, payment_method, amount, position, notes, created_at')
    .maybeSingle();

  if (error || !data) return null;

  const entry = mapRow(data as WaitlistRow);
  cache = [...(cache ?? []), entry];
  notify();
  return entry;
}

export async function notifyEntry(entryId: string): Promise<void> {
  const { error } = await supabase
    .from('waitlist_entries')
    .update({ status: 'notificado' })
    .eq('id', entryId);

  if (!error && cache) {
    cache = cache.map((e) => (e.id === entryId ? { ...e, status: 'notificado' } : e));
    notify();
  }
}

export async function confirmPayment(
  entryId: string,
  paymentMethod: PaymentMethod,
): Promise<boolean> {
  const entry = cache?.find((e) => e.id === entryId);
  if (!entry) return false;

  const { error } = await supabase
    .from('waitlist_entries')
    .update({ status: 'concluido', payment_method: paymentMethod })
    .eq('id', entryId);

  if (error) return false;

  if (!error && cache) {
    cache = cache.map((e) =>
      e.id === entryId ? { ...e, status: 'concluido', paymentMethod } : e,
    );
    notify();
  }

  // Record the financial transaction
  await recordTransaction({
    clientName: entry.clientName,
    serviceTitle: entry.serviceTitle,
    professionalName: entry.professionalName ?? 'Sem preferencia',
    amount: entry.amount,
    paymentMethod,
    source: 'fila_de_espera' as TransactionSource,
  });

  return true;
}

export async function cancelEntry(entryId: string): Promise<void> {
  const { error } = await supabase
    .from('waitlist_entries')
    .update({ status: 'cancelado' })
    .eq('id', entryId);

  if (!error && cache) {
    cache = cache.map((e) => (e.id === entryId ? { ...e, status: 'cancelado' } : e));
    notify();
  }
}
