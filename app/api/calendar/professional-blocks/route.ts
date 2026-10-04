import { randomUUID } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { bookingInterval, calendarDatabase, calendarMember, getGoogleBusy, intersects, isAllowedOrigin } from '@/lib/calendar-server';
import { isUuid } from '@/lib/public-booking-server';
import { readLimitedJson } from '@/lib/request-body';

export const runtime = 'nodejs';

const CLOCK = /^([01][0-9]|2[0-3]):[0-5][0-9]$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

function validBlockDate(value: string): boolean {
  if (!DATE.test(value)) return false;
  const parsed = new Date(`${value}T12:00:00-03:00`);
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) return false;
  const today = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(new Date());
  const days = (Date.parse(`${value}T12:00:00Z`) - Date.parse(`${today}T12:00:00Z`)) / 86_400_000;
  return days >= 0 && days <= 365;
}

async function authorizedProfessional(professionalId: string, shopId: string, role: string, email: string) {
  const { data, error } = await calendarDatabase().from('professionals')
    .select('id,email,blocks,updated_at').eq('id', professionalId).eq('barbershop_id', shopId).maybeSingle();
  if (error) throw error;
  if (!data || (role === 'staff' && (!data.email || data.email.toLowerCase() !== email.toLowerCase()))) return null;
  return data;
}

export async function POST(request: NextRequest) {
  if (!isAllowedOrigin(request.headers.get('origin'))) return NextResponse.json({ error: 'Origem inválida.' }, { status: 403 });
  const member = await calendarMember();
  if (!member) return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 });
  const parsed = await readLimitedJson(request, 8 * 1024);
  if (!parsed.ok) return NextResponse.json({ error: 'Solicitação inválida.' }, { status: parsed.status });
  const body = parsed.value as { professionalId?: unknown; dateIso?: unknown; start?: unknown; end?: unknown; reason?: unknown } | null;
  if (!body || typeof body.professionalId !== 'string' || !isUuid(body.professionalId) ||
      typeof body.dateIso !== 'string' || !validBlockDate(body.dateIso) ||
      typeof body.start !== 'string' || !CLOCK.test(body.start) ||
      typeof body.end !== 'string' || !CLOCK.test(body.end) || body.start >= body.end ||
      (body.reason !== undefined && (typeof body.reason !== 'string' || body.reason.length > 120))) {
    return NextResponse.json({ error: 'Informe profissional, data, início e fim válidos.' }, { status: 400 });
  }

  try {
    const db = calendarDatabase();
    const professional = await authorizedProfessional(body.professionalId, member.shopId, member.role, member.email);
    if (!professional) return NextResponse.json({ error: 'Profissional não encontrado ou sem permissão.' }, { status: 404 });
    const start = bookingInterval(body.dateIso, body.start, 1).start;
    const end = bookingInterval(body.dateIso, body.end, 1).start;
    const { data: bookings, error: bookingError } = await db.from('bookings')
      .select('time,duration_minutes').eq('barbershop_id', member.shopId)
      .eq('professional_id', body.professionalId).eq('date_iso', body.dateIso)
      .in('status', ['agendado', 'confirmado']);
    if (bookingError) throw bookingError;
    if ((bookings ?? []).some((booking) => intersects(
      { start: bookingInterval(body.dateIso as string, booking.time, Number(booking.duration_minutes)).start.toISOString(),
        end: bookingInterval(body.dateIso as string, booking.time, Number(booking.duration_minutes)).end.toISOString() },
      start, end,
    ))) {
      return NextResponse.json({ error: 'Não é possível bloquear um intervalo com agendamentos ativos.' }, { status: 409 });
    }
    const googleBusy = await getGoogleBusy(body.professionalId, `${body.dateIso}T00:00:00-03:00`, `${body.dateIso}T23:59:59-03:00`);
    if (googleBusy.some((interval) => intersects(interval, start, end))) {
      return NextResponse.json({ error: 'O período conflita com um evento existente no Google Agenda.' }, { status: 409 });
    }

    const blocks = Array.isArray(professional.blocks) ? professional.blocks : [];
    const blockStart = body.start as string;
    const blockEnd = body.end as string;
    const blockDate = body.dateIso as string;
    const overlapsBlock = blocks.some((block: { dateIso?: string; start?: string; end?: string }) =>
      block.dateIso === blockDate && typeof block.start === 'string' && typeof block.end === 'string' &&
      block.start < blockEnd && blockStart < block.end,
    );
    if (overlapsBlock) return NextResponse.json({ error: 'Este horário já está bloqueado.' }, { status: 409 });

    const block = {
      id: `blk-${randomUUID()}`,
      dateIso: blockDate,
      start: blockStart,
      end: blockEnd,
      reason: typeof body.reason === 'string' && body.reason.trim() ? body.reason.trim() : 'Bloqueio',
    };
    const { data: saved, error } = await db.from('professionals').update({ blocks: [...blocks, block] })
      .eq('id', professional.id).eq('barbershop_id', member.shopId).eq('updated_at', professional.updated_at)
      .select('id').maybeSingle();
    if (error) throw error;
    if (!saved) return NextResponse.json({ error: 'A agenda mudou enquanto você editava. Atualize e tente novamente.' }, { status: 409 });
    return NextResponse.json({ ok: true, block }, { status: 201, headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('[calendar] professional block:', error);
    return NextResponse.json({ error: 'Não foi possível bloquear esse horário.' }, { status: 503 });
  }
}

export async function DELETE(request: NextRequest) {
  if (!isAllowedOrigin(request.headers.get('origin'))) return NextResponse.json({ error: 'Origem inválida.' }, { status: 403 });
  const member = await calendarMember();
  if (!member) return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 });
  const parsed = await readLimitedJson(request, 4 * 1024);
  if (!parsed.ok) return NextResponse.json({ error: 'Solicitação inválida.' }, { status: parsed.status });
  const body = parsed.value as { professionalId?: unknown; blockId?: unknown } | null;
  if (!body || typeof body.professionalId !== 'string' || !isUuid(body.professionalId) ||
      typeof body.blockId !== 'string' || !/^blk-[0-9a-f-]{36}$/i.test(body.blockId)) {
    return NextResponse.json({ error: 'Bloqueio inválido.' }, { status: 400 });
  }
  try {
    const db = calendarDatabase();
    const professional = await authorizedProfessional(body.professionalId, member.shopId, member.role, member.email);
    if (!professional) return NextResponse.json({ error: 'Profissional não encontrado ou sem permissão.' }, { status: 404 });
    const blocks = Array.isArray(professional.blocks) ? professional.blocks : [];
    const nextBlocks = blocks.filter((block: { id?: string }) => block.id !== body.blockId);
    if (nextBlocks.length === blocks.length) return NextResponse.json({ error: 'Bloqueio não encontrado.' }, { status: 404 });
    const { data: saved, error } = await db.from('professionals').update({ blocks: nextBlocks })
      .eq('id', professional.id).eq('barbershop_id', member.shopId).eq('updated_at', professional.updated_at)
      .select('id').maybeSingle();
    if (error) throw error;
    if (!saved) return NextResponse.json({ error: 'A agenda mudou enquanto você editava. Atualize e tente novamente.' }, { status: 409 });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error('[calendar] remove professional block:', error);
    return NextResponse.json({ error: 'Não foi possível remover o bloqueio.' }, { status: 503 });
  }
}
