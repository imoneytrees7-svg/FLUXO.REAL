import { createSupabaseServerClient } from '@/lib/supabase-server';
import { NextRequest, NextResponse } from 'next/server';
import { calendarDatabase, createGoogleBookingEvent, isAllowedOrigin } from '@/lib/calendar-server';
import {
  busyForProfessionals, isBusinessTime, isUuid, publicProfessionals,
  slotIsFree, validBookingDate,
} from '@/lib/public-booking-server';
import { shopEntitlements } from '@/lib/booking-entitlements';
import { consumeRequestLimit, rateLimitedResponse } from '@/lib/api-rate-limit';
import { readLimitedJson } from '@/lib/request-body';
import { resolveVipBookingAccess } from '@/lib/vip-booking-access';

export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  if (!isAllowedOrigin(request.headers.get('origin'))) {
    return NextResponse.json({ error: 'Origem inválida.' }, { status: 403 });
  }
  const parsed = await readLimitedJson(request, 16 * 1024);
  if (!parsed.ok) return NextResponse.json(
    { error: parsed.status === 413 ? 'A solicitação é muito grande.' : 'JSON inválido.' },
    { status: parsed.status },
  );
  if (!parsed.value || typeof parsed.value !== 'object' || Array.isArray(parsed.value)) {
    return NextResponse.json({ error: 'Dados do agendamento inválidos.' }, { status: 400 });
  }
  const input = parsed.value as Record<string, unknown>;
  const shopId = input?.shopId, serviceId = input?.serviceId;
  const dateIso = input?.dateIso, time = input?.time;
  const name = typeof input?.clientName === 'string' ? input.clientName.trim() : null;
  const phone = typeof input?.clientPhone === 'string' ? input.clientPhone.replace(/\D/g, '') : null;
  if (typeof shopId !== 'string' || !isUuid(shopId) ||
      typeof serviceId !== 'string' || !isUuid(serviceId) ||
      typeof dateIso !== 'string' || !validBookingDate(dateIso) ||
      typeof time !== 'string' || !/^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(time) ||
      typeof name !== 'string' || name.length < 2 || name.length > 120 ||
      typeof phone !== 'string' || phone.length < 10 || phone.length > 11) {
    return NextResponse.json({ error: 'Dados do agendamento inválidos.' }, { status: 400 });
  }

  try {
    if (!await consumeRequestLimit(request, {
      scope: 'booking-confirm-ip', shopId: 'public', maxHits: 30, windowSeconds: 3600,
    })) return rateLimitedResponse(3600);
    if (!await consumeRequestLimit(request, {
      scope: 'booking-confirm-phone', shopId, subject: phone, maxHits: 8, windowSeconds: 3600,
    })) return rateLimitedResponse(3600);
    const db = calendarDatabase();
    const serverClient = await createSupabaseServerClient();
    const { data: { user: customer }, error: customerError } = await serverClient.auth.getUser();
    const customerId = !customerError && customer && !customer.is_anonymous ? customer.id : null;
    const { data: shop, error: shopError } = await db.from('barbershops')
      .select('id,deposit_enabled,deposit_type,deposit_value')
      .eq('id', shopId).maybeSingle();
    if (shopError) throw shopError;
    if (!shop) return NextResponse.json({ error: 'Barbearia não encontrada.' }, { status: 404 });
    const access = await shopEntitlements(shopId);
    const vipAccess = input.accessToken === undefined ? null : await resolveVipBookingAccess(input.accessToken, shopId);
    if ((input.accessToken !== undefined && !vipAccess) || (input.isVip === true && !vipAccess)) {
      return NextResponse.json({ error: 'Link VIP inválido ou expirado.' }, { status: 403 });
    }
    if (!access.bookable || (vipAccess !== null && !access.vip)) {
      return NextResponse.json({ error: 'Agendamento indisponível para este plano.' }, { status: 403 });
    }
    const { data: service, error: serviceError } = await db.from('services')
      .select('id,title,price,duration_minutes,commission_pct')
      .eq('id', serviceId).eq('barbershop_id', shopId).eq('active', true).eq('online_booking_enabled', true).maybeSingle();
    if (serviceError || !service) return NextResponse.json({ error: 'Serviço indisponível.' }, { status: 404 });

    const depositEnabled = shop.deposit_enabled === true;
    const configuredDeposit = Number(shop.deposit_value ?? 0);
    const requestedDeposit = shop.deposit_type === 'percent'
      ? Number(service.price) * configuredDeposit / 100
      : configuredDeposit;
    const depositAmount = depositEnabled
      ? Math.min(Number(service.price), Math.round(requestedDeposit * 100) / 100)
      : 0;

    const professionals = await publicProfessionals(shopId);
    const preferred = typeof input.professionalId === 'string' ? input.professionalId : null;
    if (preferred && !isUuid(preferred)) return NextResponse.json({ error: 'Profissional inválido.' }, { status: 400 });
    const allowed = vipAccess
      ? professionals.filter((professional) => !vipAccess.professionalId || professional.id === vipAccess.professionalId)
      : professionals.filter((professional) => !professional.only_fixed_clients);
    const candidates = preferred ? allowed.filter((p) => p.id === preferred) : allowed;
    if (vipAccess?.professionalId && preferred && preferred !== vipAccess.professionalId) {
      return NextResponse.json({ error: 'Este link VIP é válido para outro profissional.' }, { status: 403 });
    }
    if (vipAccess?.professionalId && !preferred) {
      const target = allowed.find((professional) => professional.id === vipAccess.professionalId);
      if (target) candidates.splice(0, candidates.length, target);
    }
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
        deposit: depositAmount,
        payment_method: 'local',
        commission_pct: service.commission_pct,
        commission_amount: Math.round(Number(service.price) * service.commission_pct) / 100,
        is_vip: vipAccess !== null,
      }).select('id').single();
      if (error) {
        if (error.code === '23P01') continue;
        throw error;
      }
      if (customerId) {
        const { error: historyError } = await db.from('booking_customer_accounts')
          .insert({ booking_id: booking.id, user_id: customerId });
        if (historyError) console.error('[booking] history association failed:', historyError.code);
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
      return NextResponse.json({
        bookingId: booking.id, professionalName: professional.name,
        depositEnabled, depositAmount,
      }, { status: 201, headers: { 'Cache-Control': 'no-store' } });
    }
    return NextResponse.json({ error: 'Este horário acabou de ser reservado.' }, { status: 409 });
  } catch (error) {
    console.error('[booking] confirm:', error);
    return NextResponse.json({ error: 'Não foi possível salvar o agendamento. Tente novamente.' }, { status: 503 });
  }
}
