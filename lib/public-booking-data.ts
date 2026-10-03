// Public data loaders for the customer booking page.
// Unlike the admin stores (barber-service / service-store) which resolve the
// shop via an authenticated RPC, these query by slug using the anon key —
// the RLS policies already allow public reads of barbershops, active
// professionals, and active services.

import { supabase } from '@/lib/supabase';
import type { Barber, WeekDayIndex, DaySchedule } from '@/lib/barber-types';
import { defaultWeekSchedule, initialsFromName } from '@/lib/barber-types';
import type { BookingBarber } from '@/lib/booking-types';
import type { Service } from '@/lib/services-data';

export type PublicShop = {
  id: string;
  name: string;
  slug: string;
  tagline: string;
  logoUrl: string | null;
  bannerUrl: string | null;
  primaryColor: string;
  address?: string;
};

type BarberShopRow = {
  id: string;
  name: string;
  slug: string;
  logo_url: string | null;
  banner_url: string | null;
  primary_color: string;
  address: string | null;
};

export async function fetchShopBySlug(slug: string): Promise<PublicShop | null> {
  const { data, error } = await supabase
    .from('barbershops')
    .select('id, name, slug, logo_url, banner_url, primary_color, address')
    .eq('slug', slug.toLowerCase())
    .maybeSingle();

  if (error || !data) return null;
  const row = data as BarberShopRow;
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    tagline: '',
    address: row.address ?? '',
    logoUrl: row.logo_url,
    bannerUrl: row.banner_url,
    primaryColor: row.primary_color ?? '#b8873b',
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
  blocks: unknown[] | null;
};

function mapProfessionalRow(row: ProfessionalRow): Barber {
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
    blocks: (row.blocks ?? []) as Barber['blocks'],
    initials: initialsFromName(row.name),
  };
}

export async function fetchPublicProfessionals(
  shopId: string,
): Promise<Barber[]> {
  const { data, error } = await supabase
    .from('professionals')
    .select(
      'id, name, specialty, photo_url, email, active, slot_minutes, only_fixed_clients, schedule, blocks',
    )
    .eq('barbershop_id', shopId)
    .eq('active', true)
    .order('name');

  if (error || !data) return [];
  return (data as ProfessionalRow[]).map(mapProfessionalRow);
}

export function toBookingBarber(barber: Barber): BookingBarber {
  return {
    id: barber.id,
    name: barber.name,
    initials: barber.initials,
    specialty: barber.specialty,
    onlyFixedClients: barber.onlyFixedClients,
    photoUrl: barber.photoUrl,
  };
}

type ServiceRow = {
  id: string;
  title: string;
  description: string;
  category: string;
  duration_minutes: number;
  price: number | string;
  image_url: string | null;
  active: boolean;
  sort_order: number;
};

function formatDuration(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m === 0 ? `${h}h` : `${h}h ${m}min`;
}

export async function fetchPublicServices(shopId: string): Promise<Service[]> {
  const { data, error } = await supabase
    .from('services')
    .select(
      'id, title, description, category, duration_minutes, price, image_url, active, sort_order',
    )
    .eq('barbershop_id', shopId)
    .eq('active', true)
    .order('sort_order');

  if (error || !data) return [];
  return (data as ServiceRow[]).map((row) => ({
    id: row.id,
    title: row.title,
    description: row.description,
    category: row.category,
    durationMinutes: row.duration_minutes,
    duration: formatDuration(row.duration_minutes),
    price: Number(row.price),
    image: row.image_url ?? '',
  }));
}
