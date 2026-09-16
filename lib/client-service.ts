import { supabase } from '@/lib/supabase';
import { getBookingStore, todayIso } from '@/lib/booking-store';
import type { AdminAppointment } from '@/lib/booking-store';
import { describeReminderLead } from '@/lib/client-types';
import type {
  AppointmentReminderInput,
  ClientCrmRecord,
  ClientFilter,
  ReturnReminderInput,
} from '@/lib/client-types';

type ClientRow = { id: string; name: string; phone: string; is_vip: boolean };

export function normalizePhoneDigits(raw: string): string {
  const digits = (raw || '').replace(/\D/g, '');
  if (!digits) return '';
  // Brazilian numbers: add country code when the stored phone is local (10-11 digits).
  if (digits.length <= 11) return `55${digits}`;
  return digits;
}

export function formatPhoneDisplay(raw: string): string {
  const d = normalizePhoneDigits(raw).replace(/^55/, '');
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return raw;
}

// Single source of truth: merges CRM rows (VIP flag) with appointment history
// (visits, LTV, last visit). A client without a CRM row still appears, derived
// from their appointments.
export function getClients(): ClientCrmRecord[] {
  const store = getBookingStore();
  const byPhone = new Map<string, ClientCrmRecord>();

  for (const apt of store.getAppointments()) {
    if (apt.status === 'cancelado') continue;
    const digits = normalizePhoneDigits(apt.phone);
    if (!digits) continue;
    const existing = byPhone.get(digits);
    const spent = apt.status === 'concluido' ? apt.price : 0;
    if (existing) {
      existing.visits += 1;
      existing.totalSpent += spent;
      if (!existing.lastVisitIso || apt.dateIso > existing.lastVisitIso) {
        existing.lastVisitIso = apt.dateIso;
      }
      if (apt.isVip) existing.isVip = true;
    } else {
      byPhone.set(digits, {
        id: null,
        name: apt.client || 'Cliente',
        phone: apt.phone,
        phoneDigits: digits,
        isVip: apt.isVip,
        visits: 1,
        totalSpent: spent,
        lastVisitIso: apt.dateIso,
      });
    }
  }

  return Array.from(byPhone.values()).sort(
    (a, b) => b.totalSpent - a.totalSpent || b.visits - a.visits,
  );
}

export function subscribeClients(listener: () => void): () => void {
  return getBookingStore().subscribe(listener);
}

async function resolveShopId(): Promise<string | null> {
  const { data, error } = await supabase.rpc('get_my_barbershop');
  if (error || !data || data.length === 0) return null;
  return data[0].id as string;
}

async function fetchClientRows(): Promise<ClientRow[]> {
  const shopId = await resolveShopId();
  if (!shopId) return [];
  const { data, error } = await supabase
    .from('clients')
    .select('id, name, phone, is_vip')
    .eq('barbershop_id', shopId);
  if (error) {
    console.error('[fetchClientRows] Supabase error:', error.message);
    return [];
  }
  return (data ?? []) as ClientRow[];
}

// Loads the VIP flag from the database onto the derived list, matching by phone.
export async function loadClientVipFlags(): Promise<ClientCrmRecord[]> {
  const [clients, rows] = [getClients(), await fetchClientRows()];
  const vipPhones = new Set(rows.map((r) => normalizePhoneDigits(r.phone)));
  for (const client of clients) {
    if (vipPhones.has(client.phoneDigits)) client.isVip = true;
  }
  return clients;
}

export async function setClientVip(
  client: Pick<ClientCrmRecord, 'name' | 'phoneDigits' | 'isVip'>,
): Promise<void> {
  const shopId = await resolveShopId();
  if (!shopId) {
    console.error('[setClientVip] No barbershop_id resolved — cannot upsert client.');
    return;
  }
  const { error } = await supabase
    .from('clients')
    .upsert(
      {
        name: client.name,
        phone: client.phoneDigits,
        is_vip: client.isVip,
        barbershop_id: shopId,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'phone' },
    );
  if (error) {
    console.error('[setClientVip] Supabase upsert error:', error.message, error.code);
  }
}

export function filterClients(
  clients: ClientCrmRecord[],
  filter: ClientFilter,
): ClientCrmRecord[] {
  const today = todayIso();
  const thirtyDaysAgo = new Date(`${today}T12:00:00`);
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
  const cutoffIso = thirtyDaysAgo.toISOString().slice(0, 10);

  if (filter === 'vip') return clients.filter((c) => c.isVip);
  if (filter === 'inactive') return clients.filter((c) => !c.lastVisitIso || c.lastVisitIso < cutoffIso);
  return clients;
}

export function buildAppointmentReminder(input: AppointmentReminderInput): string {
  const when =
    input.reminderMinutes && input.reminderMinutes > 0
      ? `${describeReminderLead(input.reminderMinutes)} do seu horário`
      : 'para hoje';
  return `Olá ${input.clientName}, confirmamos seu horário na ${input.shopName} ${when} às ${input.time} com ${input.professional}. Até logo!`;
}

export function buildReturnReminder(input: ReturnReminderInput): string {
  return `Olá ${input.clientName}, sentimos sua falta na ${input.shopName}! Que tal agendar um horário para cuidar do visual? Estamos esperando você.`;
}

export function whatsappDeepLink(phoneDigits: string, message: string): string {
  const target = phoneDigits ? `${phoneDigits}` : '';
  return `https://wa.me/${target}?text=${encodeURIComponent(message)}`;
}

// Reminder for the next upcoming appointment of a client, if one exists.
export function findNextAppointment(
  appointments: AdminAppointment[],
  phoneDigits: string,
): AdminAppointment | null {
  const today = todayIso();
  return (
    appointments
      .filter(
        (a) =>
          normalizePhoneDigits(a.phone) === phoneDigits &&
          (a.status === 'agendado' || a.status === 'confirmado') &&
          a.dateIso >= today,
      )
      .sort((a, b) => a.dateIso.localeCompare(b.dateIso) || a.time.localeCompare(b.time))[0] ?? null
  );
}
