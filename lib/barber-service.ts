import { supabase } from '@/lib/supabase';
import { USE_MOCK_DATA } from '@/lib/config';
import type { BookingBarber } from '@/lib/booking-types';
import { bookingBarbers as seedBarbers } from '@/lib/booking-data';
import type { Barber, ManualBlock, WeekDayIndex, DaySchedule } from '@/lib/barber-types';
import { defaultWeekSchedule, initialsFromName } from '@/lib/barber-types';

type Listener = () => void;

let barbers: Barber[] | null = null;
let realtimeChannel: ReturnType<typeof supabase.channel> | null = null;
let myShopId: string | null = null;
const listeners = new Set<Listener>();

function notify() {
  syncBookingBarbers();
  listeners.forEach((l) => l());
}

function seedFromDefaults(): Barber[] {
  if (!USE_MOCK_DATA) return [];
  return seedBarbers.map((b) => ({
    ...b,
    email: `${b.id}@barbearia.com`,
    active: true,
    slotMinutes: 30,
    schedule: defaultWeekSchedule(),
    blocks: [],
  }));
}

async function resolveShopId(): Promise<string | null> {
  if (myShopId) return myShopId;
  const { data, error } = await supabase.rpc('get_my_barbershop');
  if (error || !data || data.length === 0) return null;
  myShopId = data[0].id as string;
  return myShopId;
}

export function getBarbers(): Barber[] {
  if (barbers === null) {
    barbers = seedFromDefaults();
    void loadFromDatabase();
  }
  return barbers;
}

export function subscribeBarbers(listener: Listener): () => void {
  listeners.add(listener);
  getBarbers();
  return () => {
    listeners.delete(listener);
  };
}

type ProfessionalRow = {
  id: string;
  name: string;
  specialty: string;
  photo_url: string | null;
  email: string | null;
  active: boolean;
  slot_minutes: number;
  only_fixed_clients: boolean;
  schedule: Record<string, DaySchedule> | null;
  blocks: ManualBlock[] | null;
};

function mapRow(row: ProfessionalRow): Barber {
  const schedule = { ...defaultWeekSchedule() };
  if (row.schedule) {
    for (const key of Object.keys(row.schedule)) {
      const idx = Number(key) as WeekDayIndex;
      if (idx >= 0 && idx <= 6 && row.schedule[key]) {
        schedule[idx] = row.schedule[key];
      }
    }
  }
  return {
    id: row.id,
    name: row.name,
    specialty: row.specialty,
    photoUrl: row.photo_url ?? undefined,
    email: row.email ?? '',
    active: row.active,
    slotMinutes: row.slot_minutes,
    onlyFixedClients: row.only_fixed_clients,
    schedule,
    blocks: row.blocks ?? [],
    initials: initialsFromName(row.name),
  };
}

async function loadFromDatabase(): Promise<void> {
  const shopId = await resolveShopId();
  if (!shopId && !USE_MOCK_DATA) throw new Error('Barbearia não encontrada.');
  if (!shopId) return;

  const { data, error } = await supabase
    .from('professionals')
    .select('*')
    .eq('barbershop_id', shopId)
    .order('name');

  if (error) return;

  const next = (data ?? []).map(mapRow);
  if (JSON.stringify(next) !== JSON.stringify(barbers)) {
    barbers = next;
    notify();
  }

  if (!realtimeChannel) {
    realtimeChannel = supabase
      .channel('professionals-table-sync')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'professionals', filter: `barbershop_id=eq.${shopId}` },
        () => void loadFromDatabase(),
      )
      .subscribe();
  }
}

function toRow(barber: Barber) {
  return {
    name: barber.name,
    specialty: barber.specialty,
    photo_url: barber.photoUrl ?? null,
    email: barber.email || null,
    active: barber.active,
    slot_minutes: barber.slotMinutes,
    only_fixed_clients: barber.onlyFixedClients,
    schedule: barber.schedule as unknown as Record<string, unknown>,
    blocks: barber.blocks as unknown as unknown[],
  };
}

function isLocalId(id: string): boolean {
  // UUIDs (36 chars, hyphen-separated) are already persisted to the database.
  // Any other format (rafael, diego, marcos, barber-xxx, prof-xxx, blk-xxx)
  // is a local/temporary id that has not been saved to Supabase yet.
  return !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
}

async function persistOne(barber: Barber): Promise<void> {
  const shopId = await resolveShopId();
  if (!shopId) return;

  if (isLocalId(barber.id)) {
    const { data, error } = await supabase
      .from('professionals')
      .insert({ barbershop_id: shopId, ...toRow(barber) })
      .select('id')
      .maybeSingle();
    if (error) throw error;
    if (!data) throw new Error('Não foi possível cadastrar o profissional.');
    barber.id = data.id;
  } else {
    const { error } = await supabase.from('professionals').update(toRow(barber))
      .eq('id', barber.id).eq('barbershop_id', shopId);
    if (error) throw error;
  }
}

export function getActiveBarbers(): Barber[] {
  return getBarbers().filter((b) => b.active);
}

export async function upsertBarber(input: Omit<Barber, 'initials'> & { initials?: string }): Promise<Barber> {
  const list = getBarbers();
  const initials = input.initials || initialsFromName(input.name);

  const existingIdx = list.findIndex((b) => b.id === input.id);
  if (existingIdx >= 0) {
    const updated = { ...input, initials };
    await persistOne(updated);
    list[existingIdx] = updated;
    notify();
    return list[existingIdx];
  }

  const created: Barber = {
    ...input,
    id: input.id && !isLocalId(input.id) ? input.id : `prof-${Date.now().toString(36)}`,
    initials,
  };
  await persistOne(created);
  list.push(created);
  notify();
  return created;
}

export async function setBarberActive(id: string, active: boolean): Promise<void> {
  const barber = getBarbers().find((b) => b.id === id);
  if (!barber) return;
  await persistOne({ ...barber, active });
  barber.active = active;
  notify();
}

export function renameBarber(id: string, name: string): void {
  const barber = getBarbers().find((b) => b.id === id);
  if (!barber || !name.trim()) return;
  barber.name = name.trim();
  barber.initials = initialsFromName(barber.name);
  notify();
  void persistOne(barber).catch((error) => console.error('[barber] Falha ao salvar:', error));
}

export function setBarberMode(id: string, onlyFixedClients: boolean): void {
  const barber = getBarbers().find((b) => b.id === id);
  if (!barber) return;
  barber.onlyFixedClients = onlyFixedClients;
  notify();
  void persistOne(barber).catch((error) => console.error('[barber] Falha ao salvar:', error));
}

export function setBarberSchedule(
  id: string,
  schedule: Record<WeekDayIndex, DaySchedule>,
  slotMinutes: number,
): void {
  const barber = getBarbers().find((b) => b.id === id);
  if (!barber) return;
  barber.schedule = schedule;
  barber.slotMinutes = slotMinutes;
  notify();
  void persistOne(barber).catch((error) => console.error('[barber] Falha ao salvar:', error));
}

export function setBarberReminderMinutes(id: string, minutes: number): void {
  const barber = getBarbers().find((b) => b.id === id);
  if (!barber) return;
  barber.reminderMinutes = Math.max(0, Math.round(minutes));
  notify();
  void persistOne(barber).catch((error) => console.error('[barber] Falha ao salvar:', error));
}

export function getBarberReminderMinutes(id: string): number {
  return getBarbers().find((b) => b.id === id)?.reminderMinutes ?? 0;
}

export function addManualBlock(
  id: string,
  block: Omit<ManualBlock, 'id'>,
): void {
  const barber = getBarbers().find((b) => b.id === id);
  if (!barber) return;
  barber.blocks.push({ ...block, id: `blk-${Date.now()}-${Math.random().toString(36).slice(2, 7)}` });
  notify();
  void persistOne(barber).catch((error) => console.error('[barber] Falha ao salvar:', error));
}

export function removeManualBlock(id: string, blockId: string): void {
  const barber = getBarbers().find((b) => b.id === id);
  if (!barber) return;
  barber.blocks = barber.blocks.filter((b) => b.id !== blockId);
  notify();
  void persistOne(barber).catch((error) => console.error('[barber] Falha ao salvar:', error));
}

// Whether the barber works at the given time — weekly schedule minus breaks.
export function isWithinWorkingHours(
  barber: Barber,
  dateIso: string,
  time: string,
): boolean {
  const weekday = new Date(`${dateIso}T12:00:00`).getDay() as WeekDayIndex;
  const day = barber.schedule[weekday];
  if (!day || !day.weekday) return false;
  if (time < day.start || time >= day.end) return false;
  return !day.breaks.some((brk) => time >= brk.start && time < brk.end);
}

// Manual admin blocks (folga, reunião, imprevisto) for a specific date/time.
export function isManuallyBlocked(
  barber: Barber | null,
  dateIso: string,
  time: string,
): boolean {
  if (!barber) return false;
  return barber.blocks.some(
    (blk) => blk.dateIso === dateIso && time >= blk.start && time < blk.end,
  );
}

export function getBarberBlocks(barberId: string): ManualBlock[] {
  return getBarbers().find((b) => b.id === barberId)?.blocks ?? [];
}

// Keeps the legacy BookingBarber list in sync (VIP links, routing, availability).
export function syncBookingBarbers(): void {
  const list = getBarbers();
  for (const b of list) {
    const seed = seedBarbers.find((s) => s.id === b.id);
    if (seed) {
      seed.name = b.name;
      seed.specialty = b.specialty;
      seed.onlyFixedClients = b.onlyFixedClients;
      seed.photoUrl = b.photoUrl;
      seed.initials = b.initials;
    } else {
      seedBarbers.push({
        id: b.id,
        name: b.name,
        initials: b.initials,
        specialty: b.specialty,
        onlyFixedClients: b.onlyFixedClients,
        photoUrl: b.photoUrl,
      });
    }
  }
}
