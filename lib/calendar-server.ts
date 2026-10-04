import 'server-only';
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { createSupabaseServerClient } from '@/lib/supabase-server';

export const CALENDAR_SCOPE = [
  'https://www.googleapis.com/auth/calendar.events',
  'https://www.googleapis.com/auth/calendar.events.freebusy',
  'openid',
  'email',
].join(' ');
export const CALENDAR_CALLBACK = 'https://fluxoreal.net.br/api/calendar/callback';
export const CALENDAR_TIME_ZONE = 'America/Sao_Paulo';

export function isAllowedOrigin(origin: string | null) {
  if (!origin) return false;
  try {
    const expected = new URL(process.env.APP_ORIGIN || 'https://fluxoreal.net.br');
    const incoming = new URL(origin);
    const host = expected.hostname.replace(/^www\./, '');
    return incoming.protocol === 'https:' && incoming.port === expected.port &&
      (incoming.hostname === host || incoming.hostname === `www.${host}`);
  } catch {
    return false;
  }
}

type Connection = {
  professional_id: string;
  barbershop_id: string;
  google_email: string;
  refresh_token_ciphertext: string;
  calendar_id: string;
};

export function calendarDatabase(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error('Banco do calendário não configurado.');
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

export function googleConfiguration() {
  const id = process.env.GOOGLE_CALENDAR_CLIENT_ID;
  const secret = process.env.GOOGLE_CALENDAR_CLIENT_SECRET;
  if (!id || !secret) throw new Error('Credenciais Google Calendar não configuradas.');
  return { id, secret };
}

function encryptionKey() {
  const key = Buffer.from(process.env.GOOGLE_CALENDAR_TOKEN_KEY ?? '', 'base64');
  if (key.length !== 32) throw new Error('Chave de proteção dos tokens não configurada.');
  return key;
}

export function encryptToken(token: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', encryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(token, 'utf8'), cipher.final()]);
  return [iv, cipher.getAuthTag(), encrypted].map((part) => part.toString('base64url')).join('.');
}

function decryptToken(value: string): string {
  const [iv, tag, encrypted] = value.split('.');
  if (!iv || !tag || !encrypted) throw new Error('Token inválido.');
  const decipher = createDecipheriv('aes-256-gcm', encryptionKey(), Buffer.from(iv, 'base64url'));
  decipher.setAuthTag(Buffer.from(tag, 'base64url'));
  return Buffer.concat([decipher.update(Buffer.from(encrypted, 'base64url')), decipher.final()]).toString();
}

export async function calendarMember() {
  const client = await createSupabaseServerClient();
  const { data: auth, error } = await client.auth.getUser();
  if (error || !auth.user) return null;
  const { data: profile } = await client.from('profiles')
    .select('id, email, role, status, barbershop_id')
    .eq('id', auth.user.id).maybeSingle();
  if (!profile || profile.status !== 'active' ||
      !['owner', 'staff'].includes(profile.role) || !profile.barbershop_id) return null;
  return {
    id: profile.id as string,
    email: profile.email as string,
    role: profile.role as 'owner' | 'staff',
    shopId: profile.barbershop_id as string,
  };
}

export async function authorizedProfessional(id: string) {
  const member = await calendarMember();
  if (!member || !/^[0-9a-f-]{36}$/i.test(id)) return null;
  const db = calendarDatabase();
  const { data } = await db.from('professionals')
    .select('id, email, barbershop_id').eq('id', id).eq('barbershop_id', member.shopId).maybeSingle();
  if (!data?.email || (member.role === 'staff' && data.email.toLowerCase() !== member.email.toLowerCase())) {
    return null;
  }
  return { member, professional: data };
}

export async function getConnection(professionalId: string): Promise<Connection | null> {
  const { data, error } = await calendarDatabase().from('google_calendar_connections')
    .select('professional_id, barbershop_id, google_email, refresh_token_ciphertext, calendar_id')
    .eq('professional_id', professionalId).maybeSingle();
  if (error) throw error;
  return data as Connection | null;
}

async function googleAccessToken(connection: Connection): Promise<string> {
  const { id, secret } = googleConfiguration();
  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: id, client_secret: secret,
      refresh_token: decryptToken(connection.refresh_token_ciphertext),
      grant_type: 'refresh_token',
    }),
    cache: 'no-store',
  });
  if (!response.ok) throw new Error('A autorização do Google expirou. Reconecte a agenda.');
  const body = await response.json() as { access_token?: string };
  if (!body.access_token) throw new Error('Google não devolveu um token de acesso.');
  return body.access_token;
}

export async function googleCalendarRequest(
  connection: Connection, path: string, method: 'POST' | 'DELETE' | 'PATCH', body?: unknown,
): Promise<{ status: number; data: Record<string, unknown> }> {
  const token = await googleAccessToken(connection);
  const response = await fetch(`https://www.googleapis.com/calendar/v3/${path}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
    cache: 'no-store',
  });
  const data = method === 'DELETE' ? {} : await response.json().catch(() => ({}));
  if (!response.ok && !(method === 'DELETE' && response.status === 404)) {
    throw new Error(`Google Calendar respondeu com erro ${response.status}.`);
  }
  return { status: response.status, data };
}

export type BusyInterval = { start: string; end: string };

export async function getGoogleBusy(
  professionalId: string, from: string, to: string,
): Promise<BusyInterval[]> {
  const connection = await getConnection(professionalId);
  if (!connection) return [];
  const { data } = await googleCalendarRequest(connection, 'freeBusy', 'POST', {
    timeMin: from, timeMax: to, timeZone: CALENDAR_TIME_ZONE,
    items: [{ id: connection.calendar_id }],
  });
  const calendar = (data.calendars as Record<string, { busy?: BusyInterval[]; errors?: unknown[] }> | undefined)
    ?.[connection.calendar_id];
  if (!calendar || calendar.errors?.length) throw new Error('Não foi possível consultar a agenda Google.');
  return calendar.busy ?? [];
}

export function bookingInterval(dateIso: string, time: string, minutes: number) {
  const start = new Date(`${dateIso}T${time}:00-03:00`);
  const end = new Date(start.getTime() + minutes * 60_000);
  return { start, end };
}

export function intersects(left: BusyInterval, start: Date, end: Date) {
  return Date.parse(left.start) < end.getTime() && Date.parse(left.end) > start.getTime();
}

export async function createGoogleBookingEvent(booking: {
  id: string; professional_id: string; client_name: string; date_iso: string;
  time: string; duration_minutes: number; service_title: string;
}): Promise<string | null> {
  const connection = await getConnection(booking.professional_id);
  if (!connection) return null;
  const { start, end } = bookingInterval(booking.date_iso, booking.time, booking.duration_minutes);
  // Google accepts event IDs using base32hex characters; a UUID without hyphens qualifies.
  const eventId = booking.id.replace(/-/g, '');
  try {
    const { data } = await googleCalendarRequest(
      connection, `calendars/${encodeURIComponent(connection.calendar_id)}/events`, 'POST',
      {
        id: eventId,
        summary: `${booking.service_title} • ${booking.client_name}`,
        start: { dateTime: start.toISOString(), timeZone: CALENDAR_TIME_ZONE },
        end: { dateTime: end.toISOString(), timeZone: CALENDAR_TIME_ZONE },
        extendedProperties: { private: { fluxoRealBookingId: booking.id } },
      },
    );
    return (data.id as string) || eventId;
  } catch (error) {
    // An earlier attempt may have inserted this deterministic event ID.
    if (error instanceof Error && error.message.includes('409')) return eventId;
    throw error;
  }
}

export async function updateGoogleBookingEvent(
  booking: {
    id: string; professional_id: string; client_name: string; date_iso: string;
    time: string; duration_minutes: number; service_title: string;
  },
  existingEventId: string,
): Promise<string | null> {
  const connection = await getConnection(booking.professional_id);
  if (!connection) return null;
  if (!/^[0-9a-z_]{5,1024}$/i.test(existingEventId)) throw new Error('Evento inválido.');
  const { start, end } = bookingInterval(booking.date_iso, booking.time, booking.duration_minutes);
  const { data } = await googleCalendarRequest(
    connection,
    `calendars/${encodeURIComponent(connection.calendar_id)}/events/${encodeURIComponent(existingEventId)}`,
    'PATCH',
    {
      summary: `${booking.service_title} • ${booking.client_name}`,
      start: { dateTime: start.toISOString(), timeZone: CALENDAR_TIME_ZONE },
      end: { dateTime: end.toISOString(), timeZone: CALENDAR_TIME_ZONE },
      extendedProperties: { private: { fluxoRealBookingId: booking.id } },
    },
  );
  return (data.id as string) || existingEventId;
}

export async function deleteGoogleBookingEvent(professionalId: string, eventId: string) {
  const connection = await getConnection(professionalId);
  if (!connection) return;
  if (!/^[0-9a-z_]{5,1024}$/i.test(eventId)) throw new Error('Evento inválido.');
  await googleCalendarRequest(
    connection, `calendars/${encodeURIComponent(connection.calendar_id)}/events/${encodeURIComponent(eventId)}`,
    'DELETE',
  );
}
