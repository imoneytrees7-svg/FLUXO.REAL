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

