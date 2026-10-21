import { supabase } from '@/lib/supabase';
import { USE_MOCK_DATA } from '@/lib/config';
import { services as seedServices } from '@/lib/services-data';
import type { BarberService, ServiceFormValues } from '@/lib/service-types';
import type { Service } from '@/lib/services-data';

type Listener = () => void;

let services: BarberService[] | null = null;
let realtimeChannel: ReturnType<typeof supabase.channel> | null = null;
const listeners = new Set<Listener>();

function notify() {
  listeners.forEach((l) => l());
}

function seedFromDefaults(): BarberService[] {
  if (USE_MOCK_DATA) {
    return seedServices.map((s) => ({ ...s, active: true, onlineBookingEnabled: true, commissionPct: 50 }));
  }
  return [];
}

async function resolveShopId(): Promise<string | null> {
  const { data, error } = await supabase.rpc('get_my_barbershop');
  if (error || !data || data.length === 0) return null;
  return data[0].id as string;
}

async function requireShopId(): Promise<string> {
  const shopId = await resolveShopId();
  if (!shopId) throw new Error('Nenhuma barbearia vinculada a esta conta.');
  return shopId;
}

export function getServices(): BarberService[] {
  if (services === null) {
    services = seedFromDefaults();
    void loadFromDatabase();
  }
  return services;
}

export function subscribeServices(listener: Listener): () => void {
  listeners.add(listener);
  getServices();
  return () => {
    listeners.delete(listener);
  };
}

type ServiceRow = {
  id: string;
  title: string;
  description: string;
  category: string;
  duration_minutes: number;
  price: number | string;
  commission_pct: number | string;
  image_url: string | null;
  active: boolean;
  online_booking_enabled: boolean;
  sort_order: number;
};

function mapRow(row: ServiceRow): BarberService {
  const durationMinutes = row.duration_minutes;
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    category: row.category,
    durationMinutes,
    duration: formatDuration(durationMinutes),
    price: Number(row.price),
    commissionPct: Number(row.commission_pct),
    image: row.image_url ?? pickUnusedImage(),
    active: row.active,
    onlineBookingEnabled: row.online_booking_enabled !== false,
  };
}

async function loadFromDatabase(): Promise<void> {
  const shopId = await resolveShopId();
  if (!shopId) return;

  const { data, error } = await supabase
    .from('services')
    .select('*')
    .eq('barbershop_id', shopId)
    .order('sort_order');

  if (error) return;

  const next = (data ?? []).map(mapRow);
  if (JSON.stringify(next) !== JSON.stringify(services)) {
    services = next;
    notify();
  }

  if (!realtimeChannel) {
    realtimeChannel = supabase
      .channel('services-table-sync')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'services', filter: `barbershop_id=eq.${shopId}` },
        () => void loadFromDatabase(),
      )
      .subscribe();
  }
}

export function getServiceById(id: string): BarberService | undefined {
  return getServices().find((s) => s.id === id);
}

export function getActiveServices(): Service[] {
  return getServices()
    .filter((s) => s.active)
    .map((s) => ({
      id: s.id,
      title: s.title,
      description: s.description,
      duration: s.duration,
      durationMinutes: s.durationMinutes,
      price: s.price,
      image: s.image,
      category: s.category,
      onlineBookingEnabled: s.onlineBookingEnabled,
    }));
}

export function getPublicActiveServices(): Service[] {
  return getActiveServices().filter((service) => service.onlineBookingEnabled !== false);
}

export async function upsertService(
  values: ServiceFormValues & { id?: string },
): Promise<BarberService> {
  if (!Number.isInteger(values.durationMinutes) || values.durationMinutes < 5 || values.durationMinutes > 2147483647) {
    throw new Error('Informe uma duração inteira de pelo menos 5 minutos.');
  }
  const list = getServices();
  const idx = values.id ? list.findIndex((s) => s.id === values.id) : -1;
  if (values.id && idx < 0) throw new Error('Serviço não encontrado. Recarregue a página.');

  let id = values.id;
  if (!USE_MOCK_DATA) {
    const shopId = await requireShopId();
    const row = {
      barbershop_id: shopId,
      title: values.title,
      description: values.description,
      category: values.category,
      duration_minutes: values.durationMinutes,
      price: values.price,
      commission_pct: values.commissionPct,
      image_url: values.image ?? null,
      active: values.active,
      online_booking_enabled: values.onlineBookingEnabled,
    };
    const query = id
      ? supabase.from('services').update(row).eq('id', id).eq('barbershop_id', shopId)
      : supabase.from('services').insert(row);
    const { data, error } = await query.select('id').single();
    if (error) throw error;
    if (!data) throw new Error('Não foi possível confirmar a gravação do serviço.');
    id = data.id;
  } else {
    id ??= `svc-${crypto.randomUUID()}`;
  }
  if (!id) throw new Error('Não foi possível confirmar o identificador do serviço.');

  const saved: BarberService = {
    ...values,
    id,
    duration: formatDuration(values.durationMinutes),
    image: values.image ?? pickUnusedImage(),
  };
  if (idx >= 0) list[idx] = saved;
  else list.push(saved);
  if (USE_MOCK_DATA) syncSeed(saved);
  notify();
  return saved;
}

export async function setServiceActive(id: string, active: boolean): Promise<void> {
  const svc = getServices().find((s) => s.id === id);
  if (!svc) throw new Error('Serviço não encontrado.');
  await upsertService({ ...svc, active });
}

export async function deleteService(id: string): Promise<void> {
  const list = getServices();
  const idx = list.findIndex((s) => s.id === id);
  if (idx < 0) throw new Error('Serviço não encontrado.');
  if (!USE_MOCK_DATA) {
    const shopId = await requireShopId();
    const { data, error } = await supabase.from('services')
      .delete().eq('id', id).eq('barbershop_id', shopId).select('id').maybeSingle();
    if (error) throw error;
    if (!data) throw new Error('Serviço não removido. Confira as permissões da conta.');
  } else {
    const seedIdx = seedServices.findIndex((s) => s.id === id);
    if (seedIdx >= 0) seedServices.splice(seedIdx, 1);
  }
  const currentIdx = list.findIndex((s) => s.id === id);
  if (currentIdx >= 0) list.splice(currentIdx, 1);
  notify();
}

function formatDuration(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m === 0 ? `${h}h` : `${h}h ${m}min`;
}

function pickUnusedImage(): string {
  const used = new Set(getServices().map((s) => s.image));
  const pool = seedServices.map((s) => s.image);
  return pool.find((img) => !used.has(img)) ?? seedServices[0].image;
}

function syncSeed(updated: BarberService): void {
  const seed = seedServices.find((s) => s.id === updated.id);
  if (seed) {
    seed.title = updated.title;
    seed.description = updated.description;
    seed.onlineBookingEnabled = updated.onlineBookingEnabled;
    seed.duration = updated.duration;
    seed.durationMinutes = updated.durationMinutes;
    seed.price = updated.price;
    seed.image = updated.image;
    seed.category = updated.category;
  } else {
    seedServices.push({
      id: updated.id,
      title: updated.title,
      description: updated.description,
      duration: updated.duration,
      durationMinutes: updated.durationMinutes,
      price: updated.price,
      image: updated.image,
      category: updated.category,
      onlineBookingEnabled: updated.onlineBookingEnabled,
    });
  }
}

