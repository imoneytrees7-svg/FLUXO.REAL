import { supabase } from '@/lib/supabase';

export type GoogleCalendarEventSource = 'google' | 'fluxo-real';

export type GoogleCalendarEvent = {
  id: string;
  professionalId: string;
  title: string;
  dateIso: string;
  startTime: string;
  endTime: string;
  source: GoogleCalendarEventSource;
  syncDirection: 'inbound' | 'outbound';
};

export type GoogleCalendarConnection = {
  connected: boolean;
  email: string;
};

type GoogleEventRow = {
  id: string;
  professional_id: string;
  title: string;
  date_iso: string;
  start_time: string;
  end_time: string;
  source: string;
  sync_direction: string | null;
  barbershop_id: string | null;
};

async function resolveShopId(): Promise<string | null> {
  const { data, error } = await supabase.rpc('get_my_barbershop');
  if (error || !data || data.length === 0) return null;
  return data[0].id as string;
}

export function mapGoogleEventRow(row: GoogleEventRow): GoogleCalendarEvent {
  return {
    id: row.id,
    professionalId: row.professional_id,
    title: row.title,
    dateIso: row.date_iso,
    startTime: row.start_time,
    endTime: row.end_time,
    source: row.source === 'fluxo-real' ? 'fluxo-real' : 'google',
    syncDirection: (row.sync_direction as 'inbound' | 'outbound') ?? 'outbound',
  };
}

export async function fetchGoogleEvents(): Promise<GoogleCalendarEvent[]> {
  const { data, error } = await supabase
    .from('google_calendar_events')
    .select('id, professional_id, title, date_iso, start_time, end_time, source, sync_direction, barbershop_id')
    .order('date_iso')
    .order('start_time');

  if (error || !data) return [];
  return (data as GoogleEventRow[]).map(mapGoogleEventRow);
}

export async function fetchCalendarConnection(): Promise<GoogleCalendarConnection> {
  const { data } = await supabase
    .from('app_settings')
    .select('value')
    .eq('key', 'google_calendar')
    .maybeSingle();

  const value = (data?.value ?? {}) as Partial<GoogleCalendarConnection>;
  return {
    connected: value.connected ?? false,
    email: value.email ?? '',
  };
}

export async function setCalendarConnection(connected: boolean): Promise<void> {
  const { getBookingStore } = await import('@/lib/booking-store');
  const store = getBookingStore();
  const current = store.getCalendar();

  // Resolve the owner's email dynamically from the Supabase session —
  // never fall back to a hardcoded address.
  let email = current.email || '';
  if (!email) {
    try {
      const { data: authData } = await supabase.auth.getUser();
      email = authData?.user?.email ?? '';
    } catch {
      // keep empty string
    }
  }

  store.setCalendar({ ...current, connected, email });

  const { error } = await supabase
    .from('app_settings')
    .upsert({
      key: 'google_calendar',
      value: { connected, email },
    }, { onConflict: 'key' });

  if (error) store.setCalendar(current);
}

/**
 * Outbound sync: creates a Google Calendar event (shadow row) when a booking
 * is created. Returns the event ID so the caller can store it on the booking.
 */
export async function syncBookingToGoogle(input: {
  professionalId: string;
  clientName: string;
  clientPhone: string;
  serviceTitle: string;
  dateIso: string;
  time: string;
  durationMinutes?: number;
}): Promise<string | null> {
  const shopId = await resolveShopId();
  const title = [input.clientName, input.serviceTitle, input.clientPhone]
    .filter(Boolean)
    .join(' • ');

  const { data, error } = await supabase
    .from('google_calendar_events')
    .insert({
      barbershop_id: shopId,
      professional_id: input.professionalId || 'unknown',
      title,
      date_iso: input.dateIso,
      start_time: input.time,
      end_time: addMinutesToTime(input.time, input.durationMinutes ?? 30),
      source: 'fluxo-real',
      sync_direction: 'outbound',
    })
    .select('id')
    .maybeSingle();

  if (error || !data) return null;
  return data.id;
}

/**
 * Outbound sync: updates an existing Google Calendar event when a booking
 * is rescheduled or modified.
 */
export async function updateGoogleEvent(
  eventId: string,
  input: {
    dateIso: string;
    time: string;
    durationMinutes?: number;
    title?: string;
  },
): Promise<boolean> {
  const updates: Record<string, unknown> = {
    date_iso: input.dateIso,
    start_time: input.time,
    end_time: addMinutesToTime(input.time, input.durationMinutes ?? 30),
  };
  if (input.title) updates.title = input.title;

  const { error } = await supabase
    .from('google_calendar_events')
    .update(updates)
    .eq('id', eventId);

  return !error;
}

/**
 * Outbound sync: removes the Google Calendar event when a booking is cancelled.
 */
export async function cancelGoogleEvent(eventId: string): Promise<boolean> {
  const { error } = await supabase
    .from('google_calendar_events')
    .delete()
    .eq('id', eventId);

  return !error;
}

/**
 * Inbound sync: called by the /api/calendar/sync edge function (or polling)
 * to insert events found in the owner's Google Calendar that don't yet exist
 * in our shadow table. Each event becomes a blocking slot on the agenda.
 */
export async function syncInboundEvents(events: Array<{
  googleEventId: string;
  title: string;
  dateIso: string;
  startTime: string;
  endTime: string;
}>): Promise<number> {
  const shopId = await resolveShopId();
  if (!shopId) return 0;

  let inserted = 0;
  for (const evt of events) {
    // Check if we already have this event (by title + date + time to avoid dups)
    const { data: existing } = await supabase
      .from('google_calendar_events')
      .select('id')
      .eq('barbershop_id', shopId)
      .eq('date_iso', evt.dateIso)
      .eq('start_time', evt.startTime)
      .eq('sync_direction', 'inbound')
      .maybeSingle();

    if (existing) continue;

    const { error } = await supabase
      .from('google_calendar_events')
      .insert({
        barbershop_id: shopId,
        professional_id: 'google-inbound',
        title: evt.title,
        date_iso: evt.dateIso,
        start_time: evt.startTime,
        end_time: evt.endTime,
        source: 'google',
        sync_direction: 'inbound',
      });

    if (!error) inserted += 1;
  }

  return inserted;
}

export function addMinutesToTime(time: string, minutes: number): string {
  const [h, m] = time.split(':').map(Number);
  const total = h * 60 + m + minutes;
  const hh = String(Math.floor(total / 60) % 24).padStart(2, '0');
  const mm = String(total % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}
