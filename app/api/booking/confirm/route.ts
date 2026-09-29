import { NextRequest, NextResponse } from 'next/server';
import { calendarDatabase, createGoogleBookingEvent, isAllowedOrigin } from '@/lib/calendar-server';
import {
  busyForProfessionals, isBusinessTime, isUuid, publicProfessionals,
  slotIsFree, validBookingDate,
} from '@/lib/public-booking-server';
import { shopEntitlements } from '@/lib/booking-entitlements';
import { createCancellationToken } from '@/lib/booking-cancellation';
import { sendBookingWhatsApp, type WhatsAppStatus } from '@/lib/booking-whatsapp';

export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  if (!isAllowedOrigin(request.headers.get('origin'))) {
    return NextResponse.json({ error: 'Origem inválida.' }, { status: 403 });
  }
  const input = await request.json().catch(() => null);
  const shopId = input?.shopId, serviceId = input?.serviceId;
  const dateIso = input?.dateIso, time = input?.time;
  const name = input?.clientName?.trim(), phone = input?.clientPhone?.replace(/\D/g, '');
  if (typeof shopId !== 'string' || !isUuid(shopId) ||
      typeof serviceId !== 'string' || !isUuid(serviceId) ||
      typeof dateIso !== 'string' || !validBookingDate(dateIso) ||
      typeof time !== 'string' || !/^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(time) ||
      typeof name !== 'string' || name.length < 2 || name.length > 120 ||
      typeof phone !== 'string' || phone.length < 10 || phone.length > 11) {
    return NextResponse.json({ error: 'Dados do agendamento inválidos.' }, { status: 400 });
  }

  try {
    const db = calendarDatabase();
    const { data: shop } = await db.from('barbershops').select('id,name,address,city').eq('id', shopId).maybeSingle();
    if (!shop) return NextResponse.json({ error: 'Barbearia não encontrada.' }, { status: 404 });
    const access = await shopEntitlements(shopId);
    if (!access.bookable || (input.isVip === true && !access.vip)) {
      return NextResponse.json({ error: 'Agendamento indisponível para este plano.' }, { status: 403 });
    }
    const { data: service, error: serviceError } = await db.from('services')
      .select('id,title,price,duration_minutes,commission_pct')
      .eq('id', serviceId).eq('barbershop_id', shopId).eq('active', true).maybeSingle();
    if (serviceError || !service) return NextResponse.json({ error: 'Serviço indisponível.' }, { status: 404 });

    const professionals = await publicProfessionals(shopId);
    const preferred = typeof input.professionalId === 'string' ? input.professionalId : null;
    if (preferred && !isUuid(preferred)) return NextResponse.json({ error: 'Profissional inválido.' }, { status: 400 });
    const allowed = input.isVip === true ? professionals : professionals.filter((p) => !p.only_fixed_clients);
    const candidates = preferred ? allowed.filter((p) => p.id === preferred) : allowed;
    const free = candidates.filter((p) => isBusinessTime(p, dateIso, time, service.duration_minutes));
    if (!free.length) return NextResponse.json({ error: 'Não há profissional disponível neste horário.' }, { status: 409 });
    const busy = await busyForProfessionals(shopId, free, dateIso, dateIso);
    const available = free.filter((p) => slotIsFree(busy[p.id] ?? [], dateIso, time, service.duration_minutes));
    if (!available.length) return NextResponse.json({ error: 'Este horário acabou de ser reservado.' }, { status: 409 });

    // Try another professional when the customer did not select one and a
    // concurrent reservation consumed the first candidate.
    for (const professional of available) {
      const { data: booking, error } = await db.from('bookings').insert({
        barbershop_id: shopId,
        professional_id: professional.id,
        service_id: service.id,
        client_name: name,
        client_phone: phone,
        date_iso: dateIso,
        time,
        duration_minutes: service.duration_minutes,
        status: 'agendado',
        price: service.price,
        deposit: 0,
        payment_method: 'local',
        commission_pct: service.commission_pct,
        commission_amount: Math.round(Number(service.price) * service.commission_pct) / 100,
        is_vip: Boolean(input.isVip),
        notes: input.whatsappOptIn === true
          ? 'Cliente autorizou confirmação transacional por WhatsApp no agendamento público.'
          : null,
      }).select('id').single();
      if (error) {
        if (error.code === '23P01') continue;
        throw error;
      }
      try {
        const eventId = await createGoogleBookingEvent({
          id: booking.id, professional_id: professional.id, client_name: name,
          date_iso: dateIso, time, duration_minutes: service.duration_minutes,
          service_title: service.title,
        });
        if (eventId) {
          const { error: updateError } = await db.from('bookings').update({ google_event_id: eventId })
            .eq('id', booking.id).eq('barbershop_id', shopId);
          if (updateError) throw updateError;
        }
      } catch (calendarError) {
        // The booking remains valid. The pending-sync endpoint retries using
        // the deterministic Google event ID so a timeout does not duplicate it.
        console.error('[booking] calendar event pending:', calendarError);
      }
      const cancellationToken = createCancellationToken(booking.id);
      let whatsappStatus: WhatsAppStatus = 'not_requested';
      if (input.whatsappOptIn === true) {
        whatsappStatus = await sendBookingWhatsApp({
          bookingId: booking.id, shopId,
          phone, clientName: name, shopName: shop.name,
          serviceTitle: service.title, dateIso, time,
          professionalName: professional.name,
          address: [shop.address, shop.city].filter(Boolean).join(', '),
          cancellationToken,
        });
      }
      return NextResponse.json({
        bookingId: booking.id, professionalName: professional.name,
        whatsappStatus,
        cancellationUrl: cancellationToken
          ? new URL(`/cancelar/${cancellationToken}`, process.env.APP_ORIGIN || 'https://fluxoreal.net.br').toString()
          : null,
      }, { status: 201, headers: { 'Cache-Control': 'no-store' } });
    }
    return NextResponse.json({ error: 'Este horário acabou de ser reservado.' }, { status: 409 });
  } catch (error) {
    console.error('[booking] confirm:', error);
    return NextResponse.json({ error: 'Não foi possível salvar o agendamento. Tente novamente.' }, { status: 503 });
  }
}
