import { NextRequest, NextResponse } from 'next/server';
import { calendarDatabase, deleteGoogleBookingEvent, isAllowedOrigin } from '@/lib/calendar-server';
import { cancellationDeadline, cancellationNoticeHours, verifyCancellationToken } from '@/lib/booking-cancellation';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const headers = { 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' };

async function findBooking(token: string) {
  const id = verifyCancellationToken(token);
  if (!id) return null;
  const { data, error } = await calendarDatabase().from('bookings')
    .select('id,barbershop_id,professional_id,google_event_id,date_iso,time,status,services(title),barbershops(name),professionals(name)')
    .eq('id', id).maybeSingle();
  if (error) throw error;
  return data;
}

function eligible(booking: { status: string; date_iso: string; time: string }) {
  return ['agendado', 'confirmado'].includes(booking.status) &&
    cancellationDeadline(booking.date_iso, booking.time).getTime() > Date.now();
}

export async function GET(request: NextRequest) {
  try {
    const booking = await findBooking(request.nextUrl.searchParams.get('token') ?? '');
    if (!booking) return NextResponse.json({ error: 'Link inválido.' }, { status: 404, headers });
    const shop = booking.barbershops as unknown as { name: string } | null;
    const professional = booking.professionals as unknown as { name: string } | null;
    const service = booking.services as unknown as { title: string } | null;
    return NextResponse.json({
      shop: shop?.name ?? 'Barbearia',
      professional: professional?.name ?? 'Equipe',
      service: service?.title ?? 'Atendimento',
      date: booking.date_iso,
      time: booking.time,
      canceled: booking.status === 'cancelado',
      canCancel: eligible(booking),
      noticeHours: cancellationNoticeHours(),
    }, { headers });
  } catch (error) {
    console.error('[booking] consulta de cancelamento:', error);
    return NextResponse.json({ error: 'Não foi possível consultar a reserva.' }, { status: 503, headers });
  }
}

export async function POST(request: NextRequest) {
  if (!isAllowedOrigin(request.headers.get('origin'))) {
    return NextResponse.json({ error: 'Origem inválida.' }, { status: 403, headers });
  }
  const body = await request.json().catch(() => null);
  if (typeof body?.token !== 'string') {
    return NextResponse.json({ error: 'Link inválido.' }, { status: 400, headers });
  }
  try {
    const booking = await findBooking(body.token);
    if (!booking) return NextResponse.json({ error: 'Link inválido.' }, { status: 404, headers });
    if (!eligible(booking)) {
      return NextResponse.json({ error: booking.status === 'cancelado'
        ? 'Este agendamento já foi cancelado.'
        : `O cancelamento online exige ${cancellationNoticeHours()} horas de antecedência.` },
      { status: 409, headers });
    }
    if (booking.google_event_id && booking.professional_id) {
      await deleteGoogleBookingEvent(booking.professional_id, booking.google_event_id);
    }
    const { data, error } = await calendarDatabase().from('bookings')
      .update({ status: 'cancelado', google_event_id: null })
      .eq('id', booking.id).eq('barbershop_id', booking.barbershop_id)
      .in('status', ['agendado', 'confirmado']).select('id').maybeSingle();
    if (error) throw error;
    if (!data) return NextResponse.json({ error: 'Este agendamento já foi alterado.' }, { status: 409, headers });
    return NextResponse.json({ canceled: true }, { headers });
  } catch (error) {
    console.error('[booking] cancelamento:', error);
    return NextResponse.json({ error: 'Não foi possível cancelar. Tente novamente ou fale com a barbearia.' },
      { status: 503, headers });
  }
}
