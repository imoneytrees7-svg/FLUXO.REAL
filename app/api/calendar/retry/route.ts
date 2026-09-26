import { NextRequest, NextResponse } from 'next/server';
import { calendarDatabase, calendarMember, createGoogleBookingEvent, isAllowedOrigin } from '@/lib/calendar-server';

export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  if (!isAllowedOrigin(request.headers.get('origin'))) return NextResponse.json({ error: 'Origem inválida.' }, { status: 403 });
  const member = await calendarMember();
  if (!member || member.role !== 'owner') return NextResponse.json({ error: 'Não autorizado.' }, { status: 403 });
  try {
    const db = calendarDatabase();
    const { data: connections, error: connectionError } = await db.from('google_calendar_connections')
      .select('professional_id').eq('barbershop_id', member.shopId);
    if (connectionError) throw connectionError;
    const ids = (connections ?? []).map((c) => c.professional_id);
    if (!ids.length) return NextResponse.json({ synced: 0, pending: 0 });
    const date = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo',
      year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
    const { data: bookings, error } = await db.from('bookings')
      .select('id,professional_id,client_name,date_iso,time,duration_minutes,services(title)')
      .eq('barbershop_id', member.shopId).in('professional_id', ids)
      .in('status', ['agendado', 'confirmado'])
      .is('google_event_id', null).gte('date_iso', date).limit(30);
    if (error) throw error;
    let synced = 0;
    for (const booking of bookings ?? []) {
      try {
        const services = booking.services as unknown as { title: string } | null;
        const eventId = await createGoogleBookingEvent({
          id: booking.id, professional_id: booking.professional_id,
          client_name: booking.client_name, date_iso: booking.date_iso,
          time: booking.time, duration_minutes: booking.duration_minutes,
          service_title: services?.title || 'Atendimento',
        });
        if (!eventId) continue;
        const { error: updateError } = await db.from('bookings').update({ google_event_id: eventId })
          .eq('id', booking.id).eq('barbershop_id', member.shopId);
        if (updateError) throw updateError;
        synced += 1;
      } catch (cause) {
        console.error('[calendar] pending booking:', booking.id, cause);
      }
    }
    return NextResponse.json({ synced, pending: (bookings ?? []).length - synced });
  } catch (cause) {
    console.error('[calendar] retry:', cause);
    return NextResponse.json({ error: 'Não foi possível sincronizar os agendamentos pendentes.' }, { status: 503 });
  }
}
