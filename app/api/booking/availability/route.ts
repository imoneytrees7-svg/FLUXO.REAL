import { NextRequest, NextResponse } from 'next/server';
import { busyForProfessionals, isUuid, publicProfessionals, validBookingDate } from '@/lib/public-booking-server';
import { shopEntitlements } from '@/lib/booking-entitlements';
import { consumeRequestLimit, rateLimitedResponse } from '@/lib/api-rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const shopId = request.nextUrl.searchParams.get('shopId') ?? '';
  const dateFrom = request.nextUrl.searchParams.get('from') ?? '';
  const dateTo = request.nextUrl.searchParams.get('to') ?? '';
  if (!isUuid(shopId) || !validBookingDate(dateFrom) || !validBookingDate(dateTo) || dateFrom > dateTo) {
    return NextResponse.json({ error: 'Período inválido.' }, { status: 400 });
  }
  try {
    if (!await consumeRequestLimit(request, {
      scope: 'booking-availability', shopId: 'public', maxHits: 90, windowSeconds: 60,
    })) return rateLimitedResponse(60);
    const access = await shopEntitlements(shopId);
    if (!access.bookable) return NextResponse.json({ error: 'Agenda temporariamente indisponível.' }, { status: 403 });
    const professionals = await publicProfessionals(shopId);
    const busy = await busyForProfessionals(shopId, professionals, dateFrom, dateTo);
    return NextResponse.json({ busy }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('[booking] availability:', error);
    return NextResponse.json({ error: 'Não foi possível consultar os horários. Tente novamente.' }, { status: 503 });
  }
}
