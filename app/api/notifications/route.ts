import { NextRequest, NextResponse } from 'next/server';
import { calendarDatabase, calendarMember, isAllowedOrigin } from '@/lib/calendar-server';
import { isUuid } from '@/lib/public-booking-server';
import { readLimitedJson } from '@/lib/request-body';

export const runtime = 'nodejs';

export async function GET() {
  const member = await calendarMember();
  if (!member) return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 });
  try {
    const db = calendarDatabase();
    const [itemsResult, countResult] = await Promise.all([
      db.from('shop_notifications')
        .select('id,booking_id,type,title,body,read_at,created_at')
        .eq('barbershop_id', member.shopId).order('created_at', { ascending: false }).limit(15),
      db.from('shop_notifications').select('id', { count: 'exact', head: true })
        .eq('barbershop_id', member.shopId).is('read_at', null),
    ]);
    if (itemsResult.error) throw itemsResult.error;
    if (countResult.error) throw countResult.error;
    return NextResponse.json(
      { notifications: itemsResult.data ?? [], unreadCount: countResult.count ?? 0 },
      { headers: { 'Cache-Control': 'private, no-store, max-age=0' } },
    );
  } catch (error) {
    console.error('[notifications] list:', error);
    return NextResponse.json({ error: 'Não foi possível carregar as notificações.' }, { status: 503 });
  }
}

export async function PATCH(request: NextRequest) {
  if (!isAllowedOrigin(request.headers.get('origin'))) return NextResponse.json({ error: 'Origem inválida.' }, { status: 403 });
  const member = await calendarMember();
  if (!member) return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 });
  const parsed = await readLimitedJson(request, 2 * 1024);
  if (!parsed.ok) return NextResponse.json({ error: 'Solicitação inválida.' }, { status: parsed.status });
  const body = parsed.value as { id?: unknown; all?: unknown } | null;
  if (!body || (body.id !== undefined && (typeof body.id !== 'string' || !isUuid(body.id))) ||
      (body.id === undefined && body.all !== true)) {
    return NextResponse.json({ error: 'Notificação inválida.' }, { status: 400 });
  }
  try {
    let query = calendarDatabase().from('shop_notifications')
      .update({ read_at: new Date().toISOString() })
      .eq('barbershop_id', member.shopId).is('read_at', null);
    if (typeof body.id === 'string') query = query.eq('id', body.id);
    const { error } = await query;
    if (error) throw error;
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error('[notifications] mark read:', error);
    return NextResponse.json({ error: 'Não foi possível atualizar a notificação.' }, { status: 503 });
  }
}
