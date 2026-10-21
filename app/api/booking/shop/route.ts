import { NextRequest, NextResponse } from 'next/server';
import { calendarDatabase } from '@/lib/calendar-server';
import { consumeRequestLimit, rateLimitedResponse } from '@/lib/api-rate-limit';
import { defaultWeekSchedule, initialsFromName, type Barber } from '@/lib/barber-types';
import type { Service } from '@/lib/services-data';
import { resolveVipBookingAccess } from '@/lib/vip-booking-access';
import { shopEntitlements } from '@/lib/booking-entitlements';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function formatDuration(minutes: number) {
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  return remainder ? `${hours}h ${remainder}min` : `${hours}h`;
}

const CLOCK = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

function publicSchedule(value: unknown): Barber['schedule'] {
  const schedule = defaultWeekSchedule();
  for (let day = 0; day <= 6; day += 1) {
    schedule[day as keyof typeof schedule].weekday = false;
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) return schedule;

  const source = value as Record<string, unknown>;
  for (let day = 0; day <= 6; day += 1) {
    const raw = source[String(day)];
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue;
    const entry = raw as Record<string, unknown>;
    const validStart = typeof entry.start === 'string' && CLOCK.test(entry.start);
    const validEnd = typeof entry.end === 'string' && CLOCK.test(entry.end);
    const start = validStart ? entry.start as string : schedule[day as keyof typeof schedule].start;
    const end = validEnd ? entry.end as string : schedule[day as keyof typeof schedule].end;
    const startMinutes = Number(start.slice(0, 2)) * 60 + Number(start.slice(3));
    const endMinutes = Number(end.slice(0, 2)) * 60 + Number(end.slice(3));
    const validHours = validStart && validEnd && startMinutes < endMinutes;
    const breaks = Array.isArray(entry.breaks) ? entry.breaks.flatMap((item, index) => {
      if (!item || typeof item !== 'object' || Array.isArray(item)) return [];
      const pause = item as Record<string, unknown>;
      if (typeof pause.start !== 'string' || !CLOCK.test(pause.start) ||
          typeof pause.end !== 'string' || !CLOCK.test(pause.end)) return [];
      const pauseStart = Number(pause.start.slice(0, 2)) * 60 + Number(pause.start.slice(3));
      const pauseEnd = Number(pause.end.slice(0, 2)) * 60 + Number(pause.end.slice(3));
      if (pauseStart < startMinutes || pauseEnd > endMinutes || pauseStart >= pauseEnd) return [];
      return [{ id: `public-${day}-${index}`, start: pause.start, end: pause.end, label: '' }];
    }) : [];

    schedule[day as keyof typeof schedule] = {
      weekday: entry.weekday === true && validHours,
      start,
      end,
      breaks,
    };
  }
  return schedule;
}

export async function GET(request: NextRequest) {
  const slug = request.nextUrl.searchParams.get('slug')?.trim().toLowerCase() ?? '';
  const vipToken = request.nextUrl.searchParams.get('access_token');
  if (!/^[a-z0-9][a-z0-9-]{0,62}$/.test(slug)) {
    return NextResponse.json({ error: 'Link inválido.' }, { status: 400 });
  }

  try {
    if (!await consumeRequestLimit(request, {
      scope: 'booking-shop-data', shopId: 'public', maxHits: 60, windowSeconds: 60,
    })) return rateLimitedResponse(60);

    const db = calendarDatabase();
    const { data: shop, error: shopError } = await db.from('barbershops')
      .select('id,name,slug,logo_url,banner_url,primary_color,address,whatsapp,deposit_enabled,deposit_type,deposit_value')
      .eq('slug', slug).maybeSingle();
    if (shopError) throw shopError;
    if (!shop) return NextResponse.json({ error: 'Empresa não encontrada.' }, { status: 404 });

    const vipAccess = vipToken ? await resolveVipBookingAccess(vipToken, shop.id) : null;
    if (vipToken && !vipAccess) return NextResponse.json({ error: 'Link VIP inválido ou expirado.' }, { status: 403 });
    if (vipAccess && !(await shopEntitlements(shop.id)).vip) {
      return NextResponse.json({ error: 'Acesso VIP indisponível.' }, { status: 403 });
    }

    const [{ data: professionals, error: professionalError }, { data: services, error: serviceError }] = await Promise.all([
      db.from('professionals')
        .select('id,name,specialty,photo_url,only_fixed_clients,schedule')
        .eq('barbershop_id', shop.id).eq('active', true).order('name'),
      db.from('services')
        .select('id,title,description,category,duration_minutes,price,image_url,active,online_booking_enabled,sort_order')
        .eq('barbershop_id', shop.id).eq('active', true).eq('online_booking_enabled', true).order('sort_order'),
    ]);
    if (professionalError) throw professionalError;
    if (serviceError) throw serviceError;

    const eligibleProfessionals = (professionals ?? []).filter((row) => {
      if (!vipAccess) return !row.only_fixed_clients;
      return vipAccess.professionalId === null || row.id === vipAccess.professionalId;
    });
    const safeProfessionals: Barber[] = eligibleProfessionals.map((row) => ({
      id: row.id,
      name: row.name,
      specialty: row.specialty,
      photoUrl: row.photo_url ?? undefined,
      email: '',
      active: true,
      slotMinutes: 30,
      onlyFixedClients: row.only_fixed_clients,
      schedule: publicSchedule(row.schedule),
      blocks: [],
      initials: initialsFromName(row.name),
    }));
    const safeServices: Service[] = (services ?? []).map((row) => ({
      id: row.id,
      title: row.title,
      description: row.description,
      category: row.category,
      durationMinutes: row.duration_minutes,
      duration: formatDuration(row.duration_minutes),
      price: Number(row.price),
      image: row.image_url ?? '',
    }));

    return NextResponse.json({
      shop: {
        id: shop.id,
        name: shop.name,
        slug: shop.slug,
        tagline: '',
        logoUrl: shop.logo_url,
        bannerUrl: shop.banner_url,
        primaryColor: shop.primary_color ?? '#b8873b',
        address: shop.address ?? '',
        whatsapp: shop.whatsapp ?? '',
        depositEnabled: shop.deposit_enabled ?? false,
        depositType: shop.deposit_type === 'percent' ? 'percent' : 'fixed',
        depositValue: Number(shop.deposit_value ?? 0),
      },
      professionals: safeProfessionals,
      services: safeServices,
      vipAccess: Boolean(vipAccess),
      vipProfessionalId: vipAccess?.professionalId ?? null,
    }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    console.error('[booking] public shop data:', error instanceof Error ? error.message : 'unknown error');
    return NextResponse.json({ error: 'Não foi possível carregar o agendamento.' }, { status: 503 });
  }
}
