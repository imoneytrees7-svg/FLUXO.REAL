import { NextRequest, NextResponse } from 'next/server';
import {
  authorizedProfessional, calendarDatabase, CALENDAR_CALLBACK,
  encryptToken, googleConfiguration, getConnection,
} from '@/lib/calendar-server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function finish(request: NextRequest, status: string) {
  const response = NextResponse.redirect(new URL(`/minha-agenda?calendar=${status}`, request.url));
  response.cookies.set('fluxo-calendar-state', '', {
    httpOnly: true, secure: true, sameSite: 'lax', path: '/api/calendar/callback', maxAge: 0,
  });
  return response;
}

export async function GET(request: NextRequest) {
  const state = request.nextUrl.searchParams.get('state') ?? '';
  const cookie = request.cookies.get('fluxo-calendar-state')?.value ?? '';
  const [expected, professionalId] = cookie.split(':');
  if (!expected || state.length !== 64 || state !== expected || !professionalId) {
    return finish(request, 'erro');
  }
  if (request.nextUrl.searchParams.get('error')) return finish(request, 'recusado');
  const code = request.nextUrl.searchParams.get('code');
  if (!code) return finish(request, 'erro');

  try {
    const context = await authorizedProfessional(professionalId);
    if (!context) return finish(request, 'erro');
    const { id, secret } = googleConfiguration();
    const tokenResponse = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code, client_id: id, client_secret: secret,
        redirect_uri: CALENDAR_CALLBACK, grant_type: 'authorization_code',
      }),
      cache: 'no-store',
    });
    if (!tokenResponse.ok) throw new Error('Google não autorizou a conexão.');
    const tokens = await tokenResponse.json() as {
      access_token?: string; refresh_token?: string; scope?: string;
    };
    const scopes = tokens.scope?.split(' ') ?? [];
    if (!tokens.access_token || !scopes.includes('https://www.googleapis.com/auth/calendar.events') ||
        !scopes.includes('https://www.googleapis.com/auth/calendar.events.freebusy')) {
      throw new Error('Permissões de agenda insuficientes.');
    }
    const userInfoResponse = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
      headers: { Authorization: `Bearer ${tokens.access_token}` }, cache: 'no-store',
    });
    if (!userInfoResponse.ok) throw new Error('Conta Google não identificada.');
    const account = await userInfoResponse.json() as { email?: string; email_verified?: boolean };
    if (!account.email_verified || !account.email ||
        account.email.toLowerCase() !== context.professional.email.toLowerCase()) {
      return finish(request, 'conta-diferente');
    }
    const existing = await getConnection(professionalId);
    const refresh = tokens.refresh_token
      ? encryptToken(tokens.refresh_token)
      : existing?.google_email.toLowerCase() === account.email.toLowerCase()
        ? existing.refresh_token_ciphertext
        : null;
    if (!refresh) throw new Error('Google não emitiu autorização permanente.');
    const { error } = await calendarDatabase().from('google_calendar_connections')
      .upsert({
        professional_id: professionalId,
        barbershop_id: context.member.shopId,
        authorized_by: context.member.id,
        google_email: account.email,
        refresh_token_ciphertext: refresh,
        calendar_id: 'primary',
        updated_at: new Date().toISOString(),
      }, { onConflict: 'professional_id' });
    if (error) throw error;
    return finish(request, 'conectado');
  } catch (error) {
    console.error('[calendar] OAuth callback:', error);
    return finish(request, 'erro');
  }
}
