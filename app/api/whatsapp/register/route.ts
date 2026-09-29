import { NextRequest, NextResponse } from 'next/server';
import { calendarDatabase, calendarMember, isAllowedOrigin } from '@/lib/calendar-server';
import { connectionToken, getShopWhatsAppConnection, metaRequest } from '@/lib/whatsapp-server';

export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  if (!isAllowedOrigin(request.headers.get('origin'))) return NextResponse.json({ error: 'Origem inválida.' }, { status: 403 });
  const owner = await calendarMember();
  if (!owner || owner.role !== 'owner') return NextResponse.json({ error: 'Acesso restrito ao proprietário.' }, { status: 403 });
  const input = await request.json().catch(() => null);
  if (!/^[0-9]{6}$/.test(input?.pin ?? '')) return NextResponse.json({ error: 'Informe o PIN de seis dígitos do número na Meta.' }, { status: 400 });
  try {
    const connection = await getShopWhatsAppConnection(owner.shopId);
    if (!connection) return NextResponse.json({ error: 'Ligue o número pela Meta primeiro.' }, { status: 404 });
    await metaRequest(`${connection.phone_number_id}/register`, connectionToken(connection), {
      method: 'POST', body: { messaging_product: 'whatsapp', pin: input.pin },
    });
    const { error } = await calendarDatabase().from('whatsapp_connections')
      .update({ registration_status: 'registered', updated_at: new Date().toISOString() })
      .eq('barbershop_id', owner.shopId);
    if (error) throw error;
    return NextResponse.json({ registered: true });
  } catch (error) {
    console.error('[whatsapp] register:', error instanceof Error ? error.message : 'unknown');
    return NextResponse.json({ error: 'A Meta não concluiu o registro do número. Confira o PIN e as permissões.' }, { status: 503 });
  }
}
