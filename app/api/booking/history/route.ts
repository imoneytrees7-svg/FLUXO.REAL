import { NextRequest, NextResponse } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase-server';
import { calendarDatabase } from '@/lib/calendar-server';
import { isUuid } from '@/lib/public-booking-server';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
const headers = { 'Cache-Control': 'private, no-store' };

export async function GET(request: NextRequest) {
  const shopId = request.nextUrl.searchParams.get('shopId') ?? '';
  if (!isUuid(shopId)) return NextResponse.json({ error: 'Empresa inválida.' }, { status: 400, headers });
  try {
    const auth = await createSupabaseServerClient();
    const { data: { user }, error: authError } = await auth.auth.getUser();
    if (authError || !user || user.is_anonymous) {
      return NextResponse.json({ error: 'Entre na sua conta.' }, { status: 401, headers });
    }
    // Identity comes exclusively from the verified session, never a phone,
    // email or customer ID supplied by the caller. Both predicates are required.
    const { data, error } = await calendarDatabase().from('booking_customer_accounts')
      .select('booking:bookings!inner(id,barbershop_id,date_iso,time,price,status,service:services(title),professional:professionals(name))')
      .eq('user_id', user.id)
      .eq('booking.barbershop_id', shopId)
      .order('created_at', { ascending: false })
      .limit(100);
    if (error) throw error;
    const appointments = (data ?? []).flatMap((row) => {
      const b = Array.isArray(row.booking) ? row.booking[0] : row.booking;
      if (!b || b.barbershop_id !== shopId) return [];
      const service = Array.isArray(b.service) ? b.service[0] : b.service;
      const professional = Array.isArray(b.professional) ? b.professional[0] : b.professional;
      return [{ id: b.id, service: service?.title ?? 'Serviço',
        barber: professional?.name ?? 'Profissional',
        date: b.date_iso.split('-').reverse().join('/'), time: b.time.slice(0, 5),
        price: Number(b.price), status: b.status === 'confirmado' ? 'agendado' : b.status }];
    });
    return NextResponse.json({ appointments }, { headers });
  } catch {
    return NextResponse.json({ error: 'Não foi possível consultar seu histórico.' }, { status: 503, headers });
  }
}
