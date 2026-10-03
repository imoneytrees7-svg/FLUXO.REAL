import { NextRequest, NextResponse } from 'next/server';
import { authorizedProfessional, calendarDatabase, calendarMember, getConnection, isAllowedOrigin } from '@/lib/calendar-server';
import { readLimitedJson } from '@/lib/request-body';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const member = await calendarMember();
    if (!member) return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 });
    const { data, error } = await calendarDatabase().from('google_calendar_connections')
      .select('professional_id, google_email, connected_at')
      .eq('barbershop_id', member.shopId);
    if (error) throw error;
    let professionalsQuery = calendarDatabase().from('professionals')
      .select('id, name, email').eq('barbershop_id', member.shopId).eq('active', true);
    if (member.role === 'staff') professionalsQuery = professionalsQuery.ilike('email', member.email);
    const { data: professionals, error: professionalsError } = await professionalsQuery;
    if (professionalsError) throw professionalsError;
    return NextResponse.json({
      role: member.role,
      connections: (data ?? []).filter((connection) =>
        (professionals ?? []).some((professional) => professional.id === connection.professional_id)),
      professionals: professionals ?? [],
    }, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return NextResponse.json({ error: 'Não foi possível consultar as conexões.' }, { status: 503 });
  }
}

export async function DELETE(request: NextRequest) {
  if (!isAllowedOrigin(request.headers.get('origin'))) {
    return NextResponse.json({ error: 'Origem inválida.' }, { status: 403 });
  }
  try {
    const parsed = await readLimitedJson(request, 8 * 1024);
    if (!parsed.ok) return NextResponse.json({ error: 'Solicitação inválida.' }, { status: parsed.status });
    const professionalId = (parsed.value as { professionalId?: unknown } | null)?.professionalId;
    if (typeof professionalId !== 'string') return NextResponse.json({ error: 'Profissional inválido.' }, { status: 400 });
    const context = await authorizedProfessional(professionalId);
    if (!context) return NextResponse.json({ error: 'Não autorizado.' }, { status: 403 });
    const connection = await getConnection(professionalId);
    if (connection?.barbershop_id !== context.member.shopId) return NextResponse.json({ error: 'Conexão não encontrada.' }, { status: 404 });
    const { error } = await calendarDatabase().from('google_calendar_connections')
      .delete().eq('professional_id', professionalId).eq('barbershop_id', context.member.shopId);
    if (error) throw error;
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: 'Não foi possível desconectar.' }, { status: 503 });
  }
}
