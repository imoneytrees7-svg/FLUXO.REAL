import { NextRequest, NextResponse } from 'next/server';
import { calendarDatabase, calendarMember, isAllowedOrigin } from '@/lib/calendar-server';
import { getOrCreateVipBookingLink } from '@/lib/vip-booking-access';
import { readLimitedJson } from '@/lib/request-body';
import { isUuid } from '@/lib/public-booking-server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  if (!isAllowedOrigin(request.headers.get('origin'))) {
    return NextResponse.json({ error: 'Origem inválida.' }, { status: 403 });
  }
  const member = await calendarMember();
  if (!member || member.role !== 'owner') {
    return NextResponse.json({ error: 'Somente o proprietário pode criar links VIP.' }, { status: 403 });
  }
  const parsed = await readLimitedJson(request, 4 * 1024);
  if (!parsed.ok || !parsed.value || typeof parsed.value !== 'object' || Array.isArray(parsed.value)) {
    return NextResponse.json({ error: 'Solicitação inválida.' }, { status: parsed.ok ? 400 : parsed.status });
  }
  const professionalId = (parsed.value as { professionalId?: unknown }).professionalId;
  if (professionalId !== undefined && (typeof professionalId !== 'string' || !isUuid(professionalId))) {
    return NextResponse.json({ error: 'Profissional inválido.' }, { status: 400 });
  }

  try {
    const db = calendarDatabase();
    if (typeof professionalId === 'string') {
      const { data: professional, error } = await db.from('professionals')
        .select('id').eq('id', professionalId).eq('barbershop_id', member.shopId).eq('active', true).maybeSingle();
      if (error) throw error;
      if (!professional) return NextResponse.json({ error: 'Profissional não encontrado.' }, { status: 404 });
    }
    const { data: shop, error: shopError } = await db.from('barbershops').select('slug')
      .eq('id', member.shopId).maybeSingle();
    if (shopError) throw shopError;
    if (!shop?.slug) return NextResponse.json({ error: 'Empresa não encontrada.' }, { status: 404 });

    const link = await getOrCreateVipBookingLink(member.shopId,
      typeof professionalId === 'string' ? professionalId : null, member.id);
    return NextResponse.json({
      url: `${process.env.APP_ORIGIN || 'https://fluxoreal.net.br'}/agendar/${encodeURIComponent(shop.slug)}?access_token=${encodeURIComponent(link.token)}`,
      expiresAt: link.expiresAt,
    }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('[booking] VIP link creation failed:', error instanceof Error ? error.message : 'unknown error');
    return NextResponse.json({ error: 'Não foi possível criar o link VIP.' }, { status: 503 });
  }
}
