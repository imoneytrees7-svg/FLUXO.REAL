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
};

export function mapGoogleEventRow(row: GoogleEventRow): GoogleCalendarEvent {
  return {
    id: row.id,
    professionalId: row.professional_id,
    title: row.title,
    dateIso: row.date_iso,
    startTime: row.start_time,
    endTime: row.end_time,
    source: row.source === 'fluxo-real' ? 'fluxo-real' : 'google',
  };
}

export async function fetchGoogleEvents(): Promise<GoogleCalendarEvent[]> {
  const { data, error } = await supabase
    .from('google_calendar_events')
    .select('*')
    .order('date_iso')
    .order('start_time');

  if (error || !data) return [];
  return data.map(mapGoogleEventRow);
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

export async function syncBookingToGoogle(input: {
  professionalId: string;
  clientName: string;
  clientPhone: string;
  serviceTitle: string;
  dateIso: string;
  time: string;
}): Promise<string | null> {
  const title = [input.clientName, input.serviceTitle, input.clientPhone]
    .filter(Boolean)
    .join(' • ');

  const { data, error } = await supabase
    .from('google_calendar_events')
    .insert({
      professional_id: input.professionalId || 'unknown',
      title,
      date_iso: input.dateIso,
      start_time: input.time,
      end_time: addMinutesToTime(input.time, 30),
      source: 'fluxo-real',
    })
    .select('id')
    .maybeSingle();

  if (error || !data) return null;
  return data.id;
}

export function addMinutesToTime(time: string, minutes: number): string {
  const [h, m] = time.split(':').map(Number);
  const total = h * 60 + m + minutes;
  const hh = String(Math.floor(total / 60) % 24).padStart(2, '0');
  const mm = String(total % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}
