import { NextRequest, NextResponse } from 'next/server';
import { busyForProfessionals, isUuid, publicProfessionals, validBookingDate } from '@/lib/public-booking-server';
import { shopEntitlements } from '@/lib/booking-entitlements';
import { consumeRequestLimit, rateLimitedResponse } from '@/lib/api-rate-limit';
import { resolveVipBookingAccess } from '@/lib/vip-booking-access';
import { calendarDatabase } from '@/lib/calendar-server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const shopId = request.nextUrl.searchParams.get('shopId') ?? '';
  const dateFrom = request.nextUrl.searchParams.get('from') ?? '';
  const dateTo = request.nextUrl.searchParams.get('to') ?? '';
  const vipToken = request.nextUrl.searchParams.get('access_token');
  if (!isUuid(shopId) || !validBookingDate(dateFrom) || !validBookingDate(dateTo) || dateFrom > dateTo) {
    return NextResponse.json({ error: 'Período inválido.' }, { status: 400 });
  }
  try {
    if (!await consumeRequestLimit(request, {
      scope: 'booking-availability', shopId: 'public', maxHits: 90, windowSeconds: 60,
    })) return rateLimitedResponse(60);
    const access = await shopEntitlements(shopId);
    if (!access.bookable) return NextResponse.json({ error: 'Agenda temporariamente indisponível.' }, { status: 403 });
    const vipAccess = vipToken ? await resolveVipBookingAccess(vipToken, shopId) : null;
    if (vipToken && !vipAccess) return NextResponse.json({ error: 'Link VIP inválido ou expirado.' }, { status: 403 });
    if (vipAccess && !access.vip) return NextResponse.json({ error: 'Acesso VIP indisponível.' }, { status: 403 });
    let professionals = await publicProfessionals(shopId);
    if (!vipAccess) professionals = professionals.filter((professional) => !professional.only_fixed_clients);
    else if (vipAccess.professionalId) professionals = professionals.filter((professional) => professional.id === vipAccess.professionalId);
    if (vipAccess?.professionalId && !professionals.some((professional) => professional.id === vipAccess.professionalId)) {
      return NextResponse.json({ error: 'Profissional não disponível.' }, { status: 403 });
    }
    if (vipAccess?.professionalId) {
      const { data } = await calendarDatabase().from('professionals').select('id')
        .eq('id', vipAccess.professionalId).eq('barbershop_id', shopId).eq('active', true).maybeSingle();
      if (!data) return NextResponse.json({ error: 'Profissional não disponível.' }, { status: 403 });
    }
    const busy = await busyForProfessionals(shopId, professionals, dateFrom, dateTo);
    return NextResponse.json({ busy }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('[booking] availability:', error);
    return NextResponse.json({ error: 'Não foi possível consultar os horários. Tente novamente.' }, { status: 503 });
  }
}
