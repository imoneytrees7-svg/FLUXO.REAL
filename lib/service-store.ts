import { supabase } from '@/lib/supabase';
import { USE_MOCK_DATA } from '@/lib/config';
import { services as seedServices } from '@/lib/services-data';
import type { BarberService, ServiceFormValues } from '@/lib/service-types';
import type { Service } from '@/lib/services-data';

type Listener = () => void;

let services: BarberService[] | null = null;
let realtimeChannel: ReturnType<typeof supabase.channel> | null = null;
let myShopId: string | null = null;
const listeners = new Set<Listener>();

function notify() {
  listeners.forEach((l) => l());
}

function seedFromDefaults(): BarberService[] {
  if (USE_MOCK_DATA) {
    return seedServices.map((s) => ({ ...s, active: true, commissionPct: 50 }));
  }
  return [];
}

async function resolveShopId(): Promise<string | null> {
  if (myShopId) return myShopId;
  const { data, error } = await supabase.rpc('get_my_barbershop');
  if (error || !data || data.length === 0) return null;
  myShopId = data[0].id as string;
  return myShopId;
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

async function persist(values: BarberService): Promise<void> {
  const shopId = await resolveShopId();
  if (!shopId) return;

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
  };

  const isNew = !/^(svc-|seed-)/.test(values.id);
  if (isNew) {
    const { data, error } = await supabase
      .from('services')
      .insert(row)
      .select('id')
      .maybeSingle();
    if (!error && data) values.id = data.id;
  } else {
    await supabase.from('services').update(row).eq('id', values.id);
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
    }));
}

export function upsertService(
  values: ServiceFormValues & { id?: string },
): BarberService {
  const list = getServices();
  const idx = values.id ? list.findIndex((s) => s.id === values.id) : -1;

  if (idx >= 0) {
    const updated: BarberService = {
      ...list[idx],
      ...values,
      duration: formatDuration(values.durationMinutes),
    };
    list[idx] = updated;
    notify();
    void persist(updated);
    syncSeed(updated);
    return updated;
  }

  const created: BarberService = {
    id: `svc-${Date.now().toString(36)}`,
    ...values,
    duration: formatDuration(values.durationMinutes),
    image: values.image ?? pickUnusedImage(),
  };
  list.push(created);
  notify();
  void persist(created);
  syncSeed(created);
  return created;
}

export function setServiceActive(id: string, active: boolean): void {
  const svc = getServices().find((s) => s.id === id);
  if (!svc) return;
  svc.active = active;
  notify();
  void persist(svc);
}

export function deleteService(id: string): void {
  const list = getServices();
  const idx = list.findIndex((s) => s.id === id);
  if (idx < 0) return;
  const [removed] = list.splice(idx, 1);
  notify();
  if (!/^(svc-|seed-)/.test(id)) {
    void supabase.from('services').delete().eq('id', id);
  }
  void removed;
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
    });
  }
}
