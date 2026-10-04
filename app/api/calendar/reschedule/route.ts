import { NextRequest, NextResponse } from 'next/server';
import {
  bookingInterval,
  calendarDatabase,
  calendarMember,
  createGoogleBookingEvent,
  getGoogleBusy,
  intersects,
  isAllowedOrigin,
  updateGoogleBookingEvent,
} from '@/lib/calendar-server';
import { isUuid, publicProfessionals, isBusinessTime, validBookingDate } from '@/lib/public-booking-server';
import { readLimitedJson } from '@/lib/request-body';

export const runtime = 'nodejs';

const CLOCK = /^([01][0-9]|2[0-3]):[0-5][0-9]$/;

export async function POST(request: NextRequest) {
  if (!isAllowedOrigin(request.headers.get('origin'))) {
    return NextResponse.json({ error: 'Origem inválida.' }, { status: 403 });
  }

  const member = await calendarMember();
  if (!member) return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 });

  const parsed = await readLimitedJson(request, 8 * 1024);
  if (!parsed.ok) return NextResponse.json({ error: 'Solicitação inválida.' }, { status: parsed.status });
  const body = parsed.value as { id?: unknown; dateIso?: unknown; time?: unknown } | null;
  if (!body || typeof body.id !== 'string' || !isUuid(body.id) ||
      typeof body.dateIso !== 'string' || !validBookingDate(body.dateIso) ||
      typeof body.time !== 'string' || !CLOCK.test(body.time)) {
    return NextResponse.json({ error: 'Data ou horário inválido.' }, { status: 400 });
  }

  const db = calendarDatabase();
  try {
    const { data: booking, error } = await db.from('bookings')
      .select('id, barbershop_id, professional_id, service_id, client_name, date_iso, time, duration_minutes, status, google_event_id, services(title)')
      .eq('id', body.id).eq('barbershop_id', member.shopId).maybeSingle();
    if (error) throw error;
    if (!booking) return NextResponse.json({ error: 'Agendamento não encontrado.' }, { status: 404 });
    if (!['agendado', 'confirmado'].includes(booking.status)) {
      return NextResponse.json({ error: 'Somente agendamentos ativos podem ser remarcados.' }, { status: 409 });
    }
    if (!booking.professional_id) {
      return NextResponse.json({ error: 'Este agendamento não tem um profissional definido.' }, { status: 409 });
    }

    const { data: professional, error: professionalError } = await db.from('professionals')
      .select('id, email').eq('id', booking.professional_id).eq('barbershop_id', member.shopId).maybeSingle();
    if (professionalError) throw professionalError;
    if (!professional || (member.role === 'staff' &&
        (!professional.email || professional.email.toLowerCase() !== member.email.toLowerCase()))) {
      return NextResponse.json({ error: 'Você não tem permissão para alterar este agendamento.' }, { status: 403 });
    }

    const unchanged = booking.date_iso === body.dateIso && booking.time === body.time;

    const selectedProfessional = (await publicProfessionals(member.shopId))
      .find((item) => item.id === booking.professional_id);
    const duration = Number(booking.duration_minutes);
    if (!selectedProfessional || !isBusinessTime(selectedProfessional, body.dateIso, body.time, duration)) {
      return NextResponse.json({ error: 'O profissional não atende nesse horário ou está bloqueado.' }, { status: 409 });
    }

    const { data: existing, error: existingError } = await db.from('bookings')
      .select('id, date_iso, time, duration_minutes')
      .eq('barbershop_id', member.shopId).eq('professional_id', booking.professional_id)
      .eq('date_iso', body.dateIso).in('status', ['agendado', 'confirmado']).neq('id', booking.id);
    if (existingError) throw existingError;
    const target = bookingInterval(body.dateIso, body.time, duration);
    if (target.start.getTime() <= Date.now()) {
      return NextResponse.json({ error: 'Escolha um horário futuro.' }, { status: 400 });
    }
    if ((existing ?? []).some((item) => {
      const interval = bookingInterval(item.date_iso, item.time, Number(item.duration_minutes));
      return intersects({ start: interval.start.toISOString(), end: interval.end.toISOString() }, target.start, target.end);
    })) {
      return NextResponse.json({ error: 'Esse horário já está ocupado. Escolha outro.' }, { status: 409 });
    }

    const from = `${body.dateIso}T00:00:00-03:00`;
    const to = `${body.dateIso}T23:59:59-03:00`;
    const googleBusy = await getGoogleBusy(booking.professional_id, from, to);
    const previous = bookingInterval(booking.date_iso, booking.time, duration);
    const externalConflicts = googleBusy.filter((interval) =>
      !(Date.parse(interval.start) === previous.start.getTime() && Date.parse(interval.end) === previous.end.getTime()),
    );
    if (externalConflicts.some((interval) => intersects(interval, target.start, target.end))) {
      return NextResponse.json({ error: 'Esse horário está ocupado no Google Agenda do profissional.' }, { status: 409 });
    }

    if (!unchanged) {
      const { data: updated, error: updateError } = await db.from('bookings')
        .update({ date_iso: body.dateIso, time: body.time })
        .eq('id', booking.id).eq('barbershop_id', member.shopId)
        .in('status', ['agendado', 'confirmado']).select('id').maybeSingle();
      if (updateError?.code === '23P01') {
        return NextResponse.json({ error: 'Esse horário acabou de ser reservado. Escolha outro.' }, { status: 409 });
      }
      if (updateError) throw updateError;
      if (!updated) return NextResponse.json({ error: 'O agendamento foi alterado por outra pessoa.' }, { status: 409 });
    }

    let calendarSyncPending = false;
    if (booking.google_event_id || booking.professional_id) {
      try {
        const service = Array.isArray(booking.services) ? booking.services[0] : booking.services;
        const eventDetails = {
          id: booking.id,
          professional_id: booking.professional_id,
          client_name: booking.client_name,
          service_title: service?.title ?? 'Agendamento',
          date_iso: body.dateIso,
          time: body.time,
          duration_minutes: duration,
        };
        let eventId: string | null;
        if (booking.google_event_id) {
          eventId = await updateGoogleBookingEvent(eventDetails, booking.google_event_id);
        } else {
          const deterministicId = booking.id.replace(/-/g, '');
          try {
            eventId = await updateGoogleBookingEvent(eventDetails, deterministicId);
          } catch (googleError) {
            if (!(googleError instanceof Error) || !googleError.message.includes('404')) throw googleError;
            eventId = await createGoogleBookingEvent(eventDetails);
          }
        }
        if (eventId && eventId !== booking.google_event_id) {
          const { error: eventIdError } = await db.from('bookings').update({ google_event_id: eventId })
            .eq('id', booking.id).eq('barbershop_id', member.shopId);
          if (eventIdError) throw eventIdError;
        } else if (booking.google_event_id && !eventId) {
          calendarSyncPending = true;
        }
      } catch (calendarError) {
        calendarSyncPending = true;
        console.error('[calendar] remarcação pendente:', calendarError);
      }
    }

    return NextResponse.json({ ok: true, unchanged, calendarSyncPending }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('[calendar] reschedule:', error);
    return NextResponse.json({ error: 'Não foi possível remarcar o agendamento.' }, { status: 503 });
  }
}
