import { timingSafeEqual } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { calendarDatabase, calendarMember, isAllowedOrigin } from '@/lib/calendar-server';
import {
  ensureBookingTemplate, exchangeSignupCode, metaRequest, protectMetaToken, verifiedMetaNumber,
} from '@/lib/whatsapp-server';

export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  if (!isAllowedOrigin(request.headers.get('origin'))) return NextResponse.json({ error: 'Origem inválida.' }, { status: 403 });
  const owner = await calendarMember();
  if (!owner || owner.role !== 'owner') return NextResponse.json({ error: 'Acesso restrito ao proprietário.' }, { status: 403 });
  const input = await request.json().catch(() => null);
  const cookie = request.cookies.get('whatsapp_signup_state')?.value ?? '';
  const state = input?.state;
  const validState = typeof state === 'string' && /^[0-9a-f]{64}$/.test(state) &&
    cookie.length === state.length && timingSafeEqual(Buffer.from(cookie), Buffer.from(state));
  if (!validState || typeof input?.code !== 'string' || input.code.length > 3000 ||
      typeof input?.wabaId !== 'string' || !/^\d+$/.test(input.wabaId) ||
      typeof input?.phoneId !== 'string' || !/^\d+$/.test(input.phoneId)) {
    return NextResponse.json({ error: 'Autorização da Meta inválida ou expirada. Tente novamente.' }, { status: 400 });
  }

  const clearCookie = (response: NextResponse) => {
    response.cookies.set('whatsapp_signup_state', '', {
      httpOnly: true, secure: true, sameSite: 'lax', maxAge: 0, path: '/api/whatsapp/connect',
    });
    return response;
  };

  try {
    const { token, expiresAt } = await exchangeSignupCode(input.code);
    // Never trust IDs received from postMessage: confirm the number belongs to the WABA
    // granted by the exchanged business token before persisting any connection.
    const displayNumber = await verifiedMetaNumber(token, input.wabaId, input.phoneId);
    await metaRequest(`${input.wabaId}/subscribed_apps`, token, { method: 'POST' });
    let templateStatus = 'PENDING';
    try { templateStatus = await ensureBookingTemplate(token, input.wabaId); }
    catch { templateStatus = 'NEEDS_TEMPLATE'; }

    const { error } = await calendarDatabase().from('whatsapp_connections').upsert({
      barbershop_id: owner.shopId, waba_id: input.wabaId, phone_number_id: input.phoneId,
      display_phone_number: displayNumber,
      access_token_ciphertext: protectMetaToken(token),
      token_expires_at: expiresAt,
      template_status: templateStatus, registration_status: 'pending', updated_at: new Date().toISOString(),
    }, { onConflict: 'barbershop_id' });
    if (error) throw error;
    const { error: shopError } = await calendarDatabase().from('barbershops')
      .update({ whatsapp: displayNumber }).eq('id', owner.shopId);
    if (shopError) throw shopError;
    return clearCookie(NextResponse.json({ phone: displayNumber, templateStatus }, { headers: { 'Cache-Control': 'no-store' } }));
  } catch (error) {
    console.error('[whatsapp] onboarding:', error instanceof Error ? error.message : 'unknown');
    return clearCookie(NextResponse.json({ error: 'Não foi possível concluir a ligação. Verifique as permissões da Meta e se o número já está ligado a outra unidade.' }, { status: 503 }));
  }
}
