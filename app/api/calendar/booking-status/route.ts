import { NextRequest, NextResponse } from 'next/server';
import { calendarDatabase, calendarMember, deleteGoogleBookingEvent, isAllowedOrigin } from '@/lib/calendar-server';
import { isUuid } from '@/lib/public-booking-server';

export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  if (!isAllowedOrigin(request.headers.get('origin'))) return NextResponse.json({ error: 'Origem inválida.' }, { status: 403 });
  const member = await calendarMember();
  if (!member) return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 });
  const body = await request.json().catch(() => null);
  if (!body || typeof body.id !== 'string' || !isUuid(body.id) ||
      !['agendado', 'confirmado', 'concluido', 'cancelado'].includes(body.status)) {
    return NextResponse.json({ error: 'Estado inválido.' }, { status: 400 });
  }
  try {
    const db = calendarDatabase();
    const { data: booking, error } = await db.from('bookings')
      .select('id, professional_id, google_event_id, status').eq('id', body.id)
      .eq('barbershop_id', member.shopId).maybeSingle();
    if (error || !booking) return NextResponse.json({ error: 'Agendamento não encontrado.' }, { status: 404 });
    if (body.status === 'cancelado' && booking.google_event_id && booking.professional_id) {
      await deleteGoogleBookingEvent(booking.professional_id, booking.google_event_id);
    }
    const { error: updateError } = await db.from('bookings')
      .update({ status: body.status, google_event_id: body.status === 'cancelado' ? null : booking.google_event_id })
      .eq('id', body.id).eq('barbershop_id', member.shopId);
    if (updateError) throw updateError;
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error('[calendar] booking status:', error);
    return NextResponse.json({ error: 'Não foi possível atualizar o agendamento.' }, { status: 503 });
  }
}
