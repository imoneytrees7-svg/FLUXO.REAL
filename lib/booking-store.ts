import { supabase } from '@/lib/supabase';
import { USE_MOCK_DATA } from '@/lib/config';
import type { BookingConfirmation } from './booking-types';
import { getServiceById } from './service-store';
import { syncBookingToGoogle, cancelGoogleEvent, fetchCalendarConnection } from './google-calendar-service';

export type AdminAppointment = {
  id: string;
  client: string;
  phone: string;
  service: string;
  serviceId: string;
  professionalId: string;
  professional: string;
  time: string;
  dateIso: string;
  status: 'agendado' | 'confirmado' | 'concluido' | 'cancelado';
  price: number;
  deposit: number;
  paymentMethod: string;
  isVip: boolean;
  googleEventId: string | null;
  commissionPct: number;
  commissionAmount: number;
};

export type FinancialSnapshot = {
  dailyRevenue: number;
  appointmentsToday: number;
  avgTicket: number;
  profit: number;
};

type Listener = () => void;

export function todayIso(): string {
  const d = new Date();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${mm}-${dd}`;
}

let myShopId: string | null = null;

export async function getMyShopId(): Promise<string | null> {
  if (myShopId) return myShopId;
  const { data, error } = await supabase.rpc('get_my_barbershop');
  if (error || !data || data.length === 0) return null;
  myShopId = data[0].id as string;
  return myShopId;
}

class BookingStore {
  appointments: AdminAppointment[] = [];
  financials: FinancialSnapshot = { dailyRevenue: 0, appointmentsToday: 0, avgTicket: 0, profit: 0 };
  calendar = { connected: false, email: '' };
  loaded = false;
  private listeners = new Set<Listener>();
  private loading: Promise<void> | null = null;
  private realtimeChannel: ReturnType<typeof supabase.channel> | null = null;

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    if (!this.loading) this.loading = this.load();
    return () => { this.listeners.delete(listener); };
  }

  private async resolveShopId(): Promise<string | null> {
    return getMyShopId();
  }

  private async load(): Promise<void> {
    if (USE_MOCK_DATA) {
      this.loaded = true;
      this.notify();
      return;
    }

    try {
      const shopId = await this.resolveShopId();
      if (shopId) {
        const [apptsRes, calRes] = await Promise.all([
          supabase
            .from('bookings')
            .select(BOOKING_SELECT)
            .eq('barbershop_id', shopId)
            .order('created_at'),
          supabase
            .from('barbershops')
            .select('whatsapp, instagram, opening_hours')
            .eq('id', shopId)
            .maybeSingle(),
        ]);

        if (!apptsRes.error) {
          this.appointments = (apptsRes.data ?? []).map(mapBookingRow);
        }
        if (!calRes.error && calRes.data) {
          this.calendar = {
            connected: Boolean(calRes.data.whatsapp || calRes.data.instagram),
            email: calRes.data.whatsapp ?? '',
          };
        }
      }
    } catch {
      // database unreachable — fall back to defaults below
    } finally {
      this.loaded = true;
      this.notify();
    }
  }

  getAppointments(): AdminAppointment[] {
    return this.appointments;
  }

  getFinancials(): FinancialSnapshot {
    return this.financials;
  }

  getCalendar() {
    return this.calendar;
  }

  getLoaded() {
    return this.loaded;
  }

  setCalendar(next: { connected: boolean; email: string }) {
    this.calendar = next;
    this.notify();
  }

  private notify() {
    this.listeners.forEach((l) => l());
  }

  async addBooking(
    confirmation: BookingConfirmation,
    clientName: string,
    isVip: boolean,
    clientPhone = '',
    commissionPct = 0,
    commissionAmount = 0,
    publicShopId?: string,
  ): Promise<AdminAppointment> {
    const optimistic: AdminAppointment = {
      id: `temp-${Date.now()}`,
      client: clientName,
      phone: clientPhone,
      service: confirmation.serviceTitle,
      serviceId: confirmation.serviceId ?? '',
      professionalId: confirmation.barberId ?? '',
      professional:
        confirmation.barberName === 'Sem preferência'
          ? 'Equipe'
          : confirmation.barberName.split(' ')[0],
      time: confirmation.time,
      dateIso: confirmation.dateIso,
      status: 'confirmado',
      price: confirmation.price,
      deposit: confirmation.deposit,
      paymentMethod: confirmation.paymentMethod,
      isVip,
      googleEventId: null,
      commissionPct,
      commissionAmount,
    };

    this.appointments = [optimistic, ...this.appointments];
    this.notify();

    try {
      if (USE_MOCK_DATA) return optimistic;
      const shopId = publicShopId || await this.resolveShopId();

      if (!shopId) {
        throw new Error('No barbershop available for this booking.');
      }

      const svc = confirmation.serviceId
        ? getServiceById(confirmation.serviceId)
        : undefined;

      const row = {
        barbershop_id: shopId,
        client_name: clientName,
        client_phone: clientPhone,
        service_id: confirmation.serviceId && !confirmation.serviceId.startsWith('svc-')
          ? confirmation.serviceId
          : null,
        professional_id: optimistic.professionalId || null,
        client_id: null,
        date_iso: confirmation.dateIso,
        time: confirmation.time,
        duration_minutes: svc?.durationMinutes ?? 45,
        status: 'agendado' as const,
        price: optimistic.price,
        deposit: optimistic.deposit,
        payment_method: optimistic.paymentMethod,
        commission_pct: commissionPct,
        commission_amount: commissionAmount,
        is_vip: isVip,
      };

      // Public visitors may INSERT but cannot SELECT other customers' bookings.
      // Requesting a returned row would make a successful INSERT look like a
      // failure under RLS. The backoffice still reads its own saved row.
      if (publicShopId) {
        const { error } = await supabase.from('bookings').insert(row);
        if (error) throw error;
        const saved = { ...optimistic, status: 'agendado' as const };
        this.appointments = this.appointments.map((a) => a.id === optimistic.id ? saved : a);
        this.notify();
        return saved;
      }

      const { data, error } = await supabase.from('bookings').insert(row)
        .select(BOOKING_SELECT).maybeSingle();

      if (error || !data) {
        throw new Error('insert-failed');
      }

      const saved = mapBookingRow(data);
      this.appointments = this.appointments.map((a) => (a.id === optimistic.id ? saved : a));
      this.notify();

      // Outbound Google Calendar sync: create a shadow event if connected.
      this.syncBookingOutbound(saved).catch(() => undefined);

      return saved;
    } catch {
      this.appointments = this.appointments.filter((a) => a.id !== optimistic.id);
      this.notify();
      throw new Error('Não foi possível salvar o agendamento. Tente novamente.');
    }
  }

  async updateStatus(
    id: string,
    status: AdminAppointment['status'],
  ): Promise<void> {
    const before = this.appointments;
    this.appointments = this.appointments.map((a) =>
      a.id === id ? { ...a, status } : a,
    );
    this.notify();

    if (USE_MOCK_DATA || id.startsWith('temp-')) return;

    const { error } = await supabase.from('bookings').update({ status }).eq('id', id);
    if (error) {
      this.appointments = before;
      this.notify();
      throw new Error('Não foi possível atualizar o status.');
    }

    // Outbound Google Calendar sync: remove the shadow event on cancellation.
    if (status === 'cancelado') {
      const appt = this.appointments.find((a) => a.id === id);
      if (appt?.googleEventId) {
        cancelGoogleEvent(appt.googleEventId).catch(() => undefined);
      }
    }
  }

  async connectRealtime(): Promise<void> {
    if (this.realtimeChannel) return;
    const shopId = await this.resolveShopId();
    if (!shopId) return;
    this.realtimeChannel = supabase
      .channel('fluxo-real-bookings-sync')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'bookings', filter: `barbershop_id=eq.${shopId}` },
        () => void this.refreshAppointments(),
      )
      .subscribe();
  }

  async refreshAppointments(): Promise<void> {
    const shopId = await this.resolveShopId();
    if (!shopId) return;
    const { data, error } = await supabase
      .from('bookings')
      .select(BOOKING_SELECT)
      .eq('barbershop_id', shopId)
      .order('created_at');
    if (error || !data) return;
    this.appointments = data.map(mapBookingRow);
    this.notify();
  }

  async refreshSettings(): Promise<void> {
    // Financial snapshot and calendar connection now live on barbershops /
    // derived data; nothing to refresh from app_settings anymore.
    this.notify();
  }

  private async syncBookingOutbound(appt: AdminAppointment): Promise<void> {
    const cal = await fetchCalendarConnection();
    if (!cal.connected) return;

    const eventId = await syncBookingToGoogle({
      professionalId: appt.professionalId || 'unknown',
      clientName: appt.client,
      clientPhone: appt.phone,
      serviceTitle: appt.service,
      dateIso: appt.dateIso,
      time: appt.time,
    });

    if (eventId && !appt.id.startsWith('temp-')) {
      // Store the event ID on the booking row for future updates/cancellation.
      await supabase
        .from('bookings')
        .update({ google_event_id: eventId })
        .eq('id', appt.id);

      this.appointments = this.appointments.map((a) =>
        a.id === appt.id ? { ...a, googleEventId: eventId } : a,
      );
      this.notify();
    }
  }
}

const BOOKING_SELECT = '*, professionals(name), services(title)';

type BookingRowWithNames = Record<string, unknown> & {
  professionals?: { name: string } | null;
  services?: { title: string } | null;
};

function mapBookingRow(row: BookingRowWithNames): AdminAppointment {
  const r = row as unknown as {
    id: string;
    client_name: string;
    client_phone: string;
    service_id: string | null;
    professional_id: string | null;
    date_iso: string;
    time: string;
    status: AdminAppointment['status'];
    price: number | string;
    deposit: number | string;
    payment_method: string;
    is_vip: boolean;
    google_event_id: string | null;
    commission_pct: number | string | null;
    commission_amount: number | string | null;
  };
  const profId = r.professional_id ?? '';
  return {
    id: r.id,
    client: r.client_name,
    phone: r.client_phone,
    service: row.services?.title ?? '',
    serviceId: r.service_id ?? '',
    professionalId: profId,
    professional: row.professionals?.name ?? '',
    time: r.time,
    dateIso: r.date_iso,
    status: r.status,
    price: Number(r.price),
    deposit: Number(r.deposit),
    paymentMethod: r.payment_method === 'card' ? 'card' : r.payment_method === 'local' ? 'local' : 'pix',
    isVip: r.is_vip,
    googleEventId: r.google_event_id,
    commissionPct: Number(r.commission_pct ?? 50),
    commissionAmount: Number(r.commission_amount ?? 0),
  };
}

let storeInstance: BookingStore | null = null;

export function getBookingStore(): BookingStore {
  if (!storeInstance) storeInstance = new BookingStore();
  return storeInstance;
}
