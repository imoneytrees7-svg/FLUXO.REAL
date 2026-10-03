import { NextRequest, NextResponse } from 'next/server';
import { calendarDatabase, calendarMember, deleteGoogleBookingEvent, isAllowedOrigin } from '@/lib/calendar-server';
import { isUuid } from '@/lib/public-booking-server';
import { readLimitedJson } from '@/lib/request-body';

export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  if (!isAllowedOrigin(request.headers.get('origin'))) return NextResponse.json({ error: 'Origem inválida.' }, { status: 403 });
  const member = await calendarMember();
  if (!member) return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 });
  const parsed = await readLimitedJson(request, 8 * 1024);
  if (!parsed.ok) return NextResponse.json({ error: 'Solicitação inválida.' }, { status: parsed.status });
  const body = parsed.value as { id?: unknown; status?: unknown } | null;
  if (!body || typeof body.id !== 'string' || !isUuid(body.id) || typeof body.status !== 'string' ||
      !['concluido', 'cancelado'].includes(body.status)) {
    return NextResponse.json({ error: 'Estado inválido.' }, { status: 400 });
  }
  try {
    const db = calendarDatabase();
    const { data: booking, error } = await db.from('bookings')
      .select('id, professional_id, google_event_id, status').eq('id', body.id)
      .eq('barbershop_id', member.shopId).maybeSingle();
    if (error || !booking) return NextResponse.json({ error: 'Agendamento não encontrado.' }, { status: 404 });
    if (member.role === 'staff') {
      if (!booking.professional_id) return NextResponse.json({ error: 'Profissional não autorizado.' }, { status: 403 });
      const { data: professional, error: professionalError } = await db.from('professionals')
        .select('email').eq('id', booking.professional_id).eq('barbershop_id', member.shopId).maybeSingle();
      if (professionalError) throw professionalError;
      if (!professional?.email || professional.email.toLowerCase() !== member.email.toLowerCase()) {
        return NextResponse.json({ error: 'Profissional não autorizado.' }, { status: 403 });
      }
    }
    if (!['agendado', 'confirmado'].includes(booking.status)) {
      return NextResponse.json({ error: 'Este agendamento já foi concluído ou cancelado.' }, { status: 409 });
    }
    if (body.status === 'cancelado' && booking.google_event_id && booking.professional_id) {
      await deleteGoogleBookingEvent(booking.professional_id, booking.google_event_id);
    }
    const { data: updated, error: updateError } = await db.from('bookings')
      .update({ status: body.status, google_event_id: body.status === 'cancelado' ? null : booking.google_event_id })
      .eq('id', body.id).eq('barbershop_id', member.shopId)
      .in('status', ['agendado', 'confirmado']).select('id').maybeSingle();
    if (updateError) throw updateError;
    if (!updated) return NextResponse.json({ error: 'Este agendamento já foi alterado.' }, { status: 409 });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error('[calendar] booking status:', error);
    return NextResponse.json({ error: 'Não foi possível atualizar o agendamento.' }, { status: 503 });
  }
}
