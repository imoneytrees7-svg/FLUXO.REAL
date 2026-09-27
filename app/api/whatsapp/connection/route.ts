import { NextResponse } from 'next/server';
import { NextRequest } from 'next/server';
import { calendarDatabase, calendarMember, isAllowedOrigin } from '@/lib/calendar-server';
import { getShopWhatsAppConnection, metaSignupConfig, refreshBookingTemplate } from '@/lib/whatsapp-server';

export const runtime = 'nodejs';

export async function GET() {
  const owner = await calendarMember();
  if (!owner || owner.role !== 'owner') return NextResponse.json({ error: 'Acesso restrito ao proprietário.' }, { status: 403 });
  let signup: ReturnType<typeof metaSignupConfig> | null = null;
  try { signup = metaSignupConfig(); } catch { /* unavailable until Meta app is configured */ }
  try {
    const connection = await getShopWhatsAppConnection(owner.shopId);
    let templateStatus = connection?.token_expires_at && Date.parse(connection.token_expires_at) <= Date.now()
      ? 'TOKEN_EXPIRED' : connection?.template_status ?? null;
    if (connection && templateStatus !== 'APPROVED' && templateStatus !== 'TOKEN_EXPIRED') {
      try { templateStatus = await refreshBookingTemplate(owner.shopId, connection); }
      catch { /* retain the last verified status; Meta may be temporarily offline */ }
    }
    return NextResponse.json({ configured: Boolean(signup), signup, connection: connection
      ? { phone: connection.display_phone_number, templateStatus, registrationStatus: connection.registration_status,
          tokenExpiresAt: connection.token_expires_at }
      : null }, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return NextResponse.json({ error: 'Não foi possível consultar a integração.' }, { status: 503 });
  }
}

export async function DELETE(request: NextRequest) {
  if (!isAllowedOrigin(request.headers.get('origin'))) return NextResponse.json({ error: 'Origem inválida.' }, { status: 403 });
  const owner = await calendarMember();
  if (!owner || owner.role !== 'owner') return NextResponse.json({ error: 'Acesso restrito ao proprietário.' }, { status: 403 });
  try {
    const { error } = await calendarDatabase().from('whatsapp_connections')
      .delete().eq('barbershop_id', owner.shopId);
    if (error) throw error;
    return NextResponse.json({ disconnected: true });
  } catch { return NextResponse.json({ error: 'Não foi possível desligar esta conta.' }, { status: 503 }); }
}
