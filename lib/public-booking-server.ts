import 'server-only';
import { calendarDatabase, bookingInterval, CALENDAR_TIME_ZONE, getGoogleBusy, intersects, type BusyInterval } from '@/lib/calendar-server';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CLOCK = /^([01][0-9]|2[0-3]):[0-5][0-9]$/;
export const isUuid = (value: string): boolean => UUID.test(value);

type Professional = {
  id: string;
  barbershop_id: string;
  name: string;
  active: boolean;
  schedule: Record<string, {
    weekday: boolean; start: string; end: string;
    breaks?: Array<{ start: string; end: string }>;
  }>;
  blocks: Array<{ dateIso: string; start: string; end: string }>;
  only_fixed_clients: boolean;
};

export function isBusinessTime(professional: Professional, dateIso: string, time: string, duration: number) {
  if (!CLOCK.test(time)) return false;
  const day = new Date(`${dateIso}T12:00:00-03:00`).getUTCDay();
  const schedule = professional.schedule?.[String(day)];
  const [hour, minute] = time.split(':').map(Number);
  const start = hour * 60 + minute, end = start + duration;
  const toMinutes = (clock: string) => {
    if (!CLOCK.test(clock)) return -1;
    const [h, m] = clock.split(':').map(Number);
    return h * 60 + m;
  };
  if (!schedule?.weekday || start < toMinutes(schedule.start) || end > toMinutes(schedule.end)) return false;
  if (schedule.breaks?.some((b) => start < toMinutes(b.end) && end > toMinutes(b.start))) return false;
  if (professional.blocks?.some((b) => b.dateIso === dateIso &&
      start < toMinutes(b.end) && end > toMinutes(b.start))) return false;
  return true;
}

export function validBookingDate(dateIso: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateIso)) return false;
  const actual = new Date(`${dateIso}T12:00:00-03:00`);
  if (!Number.isFinite(actual.getTime()) || actual.toISOString().slice(0, 10) !== dateIso) return false;
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: CALENDAR_TIME_ZONE,
    year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  const days = (Date.parse(dateIso) - Date.parse(today)) / 86_400_000;
  return days >= 0 && days < 7;
}

export async function publicProfessionals(shopId: string): Promise<Professional[]> {
  if (!isUuid(shopId)) throw new Error('Barbearia inválida.');
  const { data, error } = await calendarDatabase().from('professionals')
    .select('id, barbershop_id, name, active, schedule, blocks, only_fixed_clients')
    .eq('barbershop_id', shopId).eq('active', true);
  if (error) throw error;
  return (data ?? []) as Professional[];
}

export async function busyForProfessionals(
  shopId: string, professionals: Professional[], dateFrom: string, dateTo: string,
): Promise<Record<string, BusyInterval[]>> {
  const db = calendarDatabase();
  const ids = professionals.map((p) => p.id);
  if (ids.length === 0) return {};
  const { data: existing, error } = await db.from('bookings')
    .select('professional_id,date_iso,time,duration_minutes')
    .eq('barbershop_id', shopId).in('professional_id', ids)
    .in('status', ['agendado', 'confirmado'])
    .gte('date_iso', dateFrom).lte('date_iso', dateTo);
  if (error) throw error;
  const result: Record<string, BusyInterval[]> = {};
  for (const professional of professionals) {
    const bookings = (existing ?? []).filter((b) => b.professional_id === professional.id);
    const bookedIntervals = bookings.map((b) => {
      const interval = bookingInterval(b.date_iso, b.time, b.duration_minutes);
      return { start: interval.start.toISOString(), end: interval.end.toISOString() };
    });
    const manualBlocks = (professional.blocks ?? []).flatMap((block) => {
      if (block.dateIso < dateFrom || block.dateIso > dateTo ||
          !CLOCK.test(block.start) || !CLOCK.test(block.end)) return [];
      const start = new Date(`${block.dateIso}T${block.start}:00-03:00`);
      const end = new Date(`${block.dateIso}T${block.end}:00-03:00`);
      if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime()) || end <= start) return [];
      return [{ start: start.toISOString(), end: end.toISOString() }];
    });
    result[professional.id] = [...bookedIntervals, ...manualBlocks];
  }
  const from = `${dateFrom}T00:00:00-03:00`;
  const to = `${dateTo}T23:59:59-03:00`;
  await Promise.all(professionals.map(async (professional) => {
    result[professional.id].push(...await getGoogleBusy(professional.id, from, to));
  }));
  return result;
}

export function slotIsFree(busy: BusyInterval[], dateIso: string, time: string, duration: number) {
  const { start, end } = bookingInterval(dateIso, time, duration);
  if (start.getTime() <= Date.now()) return false;
  return !busy.some((interval) => intersects(interval, start, end));
}
