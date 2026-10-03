import { NextRequest, NextResponse } from 'next/server';
import { authorizedProfessional, calendarDatabase, calendarMember, createGoogleBookingEvent, isAllowedOrigin } from '@/lib/calendar-server';
import { isUuid } from '@/lib/public-booking-server';
import { readLimitedJson } from '@/lib/request-body';

export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  if (!isAllowedOrigin(request.headers.get('origin'))) {
    return NextResponse.json({ error: 'Origem inválida.' }, { status: 403 });
  }
  const member = await calendarMember();
  if (!member) return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 });
  const parsed = await readLimitedJson(request, 8 * 1024);
  if (!parsed.ok) return NextResponse.json({ error: 'Solicitação inválida.' }, { status: parsed.status });
  const id = (parsed.value as { bookingId?: unknown } | null)?.bookingId;
  if (typeof id !== 'string' || !isUuid(id)) return NextResponse.json({ error: 'Agendamento inválido.' }, { status: 400 });
  try {
    const db = calendarDatabase();
    const { data: booking, error } = await db.from('bookings')
      .select('id,professional_id,client_name,date_iso,time,duration_minutes,status,google_event_id,services(title)')
      .eq('id', id).eq('barbershop_id', member.shopId).maybeSingle();
    if (error || !booking) return NextResponse.json({ error: 'Agendamento não encontrado.' }, { status: 404 });
    if (booking.professional_id && member.role === 'staff' &&
        !await authorizedProfessional(booking.professional_id)) {
      return NextResponse.json({ error: 'Profissional não autorizado.' }, { status: 403 });
    }
    if (booking.google_event_id || !booking.professional_id ||
        !['agendado', 'confirmado'].includes(booking.status)) return NextResponse.json({ synced: false });
    const services = booking.services as unknown as { title: string } | null;
    const eventId = await createGoogleBookingEvent({
      id: booking.id, professional_id: booking.professional_id,
      client_name: booking.client_name, date_iso: booking.date_iso,
      time: booking.time, duration_minutes: booking.duration_minutes,
      service_title: services?.title || 'Atendimento',
    });
    if (!eventId) return NextResponse.json({ synced: false });
    const { error: updateError } = await db.from('bookings')
      .update({ google_event_id: eventId }).eq('id', id).eq('barbershop_id', member.shopId);
    if (updateError) throw updateError;
    return NextResponse.json({ synced: true });
  } catch (error) {
    console.error('[calendar] sync booking:', error);
    return NextResponse.json({ error: 'Sincronização pendente.' }, { status: 503 });
  }
}
