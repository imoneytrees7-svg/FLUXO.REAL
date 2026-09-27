import { randomBytes } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { calendarMember, isAllowedOrigin } from '@/lib/calendar-server';
import { metaSignupConfig } from '@/lib/whatsapp-server';

export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  if (!isAllowedOrigin(request.headers.get('origin'))) return NextResponse.json({ error: 'Origem inválida.' }, { status: 403 });
  const owner = await calendarMember();
  if (!owner || owner.role !== 'owner') return NextResponse.json({ error: 'Acesso restrito ao proprietário.' }, { status: 403 });
  try {
    const signup = metaSignupConfig();
    const state = randomBytes(32).toString('hex');
    const response = NextResponse.json({ signup, state }, { headers: { 'Cache-Control': 'no-store' } });
    response.cookies.set('whatsapp_signup_state', state, {
      httpOnly: true, secure: true, sameSite: 'lax', maxAge: 600, path: '/api/whatsapp/connect',
    });
    return response;
  } catch {
    return NextResponse.json({ error: 'Cadastro da Meta ainda não configurado.' }, { status: 503 });
  }
}
