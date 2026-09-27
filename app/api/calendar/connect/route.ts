import { randomBytes } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { authorizedProfessional, CALENDAR_CALLBACK, CALENDAR_SCOPE, googleConfiguration } from '@/lib/calendar-server';
import { shopEntitlements } from '@/lib/booking-entitlements';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  if (request.nextUrl.origin !== 'https://fluxoreal.net.br') {
    const canonical = new URL('/api/calendar/connect', CALENDAR_CALLBACK);
    canonical.search = request.nextUrl.search;
    return NextResponse.redirect(canonical);
  }
  try {
    const professionalId = request.nextUrl.searchParams.get('professionalId') ?? '';
    const context = await authorizedProfessional(professionalId);
    if (!context) {
      return NextResponse.json({ error: 'Profissional não autorizado.' }, { status: 403 });
    }
    const access = await shopEntitlements(context.member.shopId);
    if (!access.calendar) return NextResponse.json({ error: 'Integração disponível nos planos Pro VIP e Empire.' }, { status: 403 });
    const { id } = googleConfiguration();
    if (!process.env.GOOGLE_CALENDAR_TOKEN_KEY) throw new Error('Criptografia não configurada.');
    const state = randomBytes(32).toString('hex');
    const google = new URL('https://accounts.google.com/o/oauth2/v2/auth');
    google.search = new URLSearchParams({
      client_id: id,
      redirect_uri: CALENDAR_CALLBACK,
      response_type: 'code',
      access_type: 'offline',
      prompt: 'consent',
      scope: CALENDAR_SCOPE,
      state,
    }).toString();
    const response = NextResponse.redirect(google);
    response.cookies.set('fluxo-calendar-state', `${state}:${professionalId}`, {
      httpOnly: true, secure: true, sameSite: 'lax', path: '/api/calendar/callback', maxAge: 600,
    });
    return response;
  } catch {
    return NextResponse.json({ error: 'Integração Google ainda não configurada.' }, { status: 503 });
  }
}
