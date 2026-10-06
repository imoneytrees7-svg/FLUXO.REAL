import 'server-only';

import { createHmac } from 'node:crypto';
import type { NextRequest } from 'next/server';
import { calendarDatabase } from '@/lib/calendar-server';

export class RateLimitUnavailableError extends Error {
  constructor() {
    super('Rate limit storage is unavailable.');
    this.name = 'RateLimitUnavailableError';
  }
}

function clientIp(request: NextRequest): string {
  // x-forwarded-for is client-influenced on some proxy paths. Prefer the
  // platform-populated single-address header and never persist or log the IP.
  const realIp = request.headers.get('x-real-ip')?.trim();
  const ip = realIp;
  if (ip) return ip.slice(0, 64);
  if (process.env.NODE_ENV !== 'production') return '127.0.0.1';
  throw new RateLimitUnavailableError();
}

export async function consumeRequestLimit(
  request: NextRequest,
  options: {
    scope: string;
    shopId: string;
    maxHits: number;
    windowSeconds: number;
    subject?: string;
  },
): Promise<boolean> {
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!secret) throw new RateLimitUnavailableError();
  const identity = options.subject ?? clientIp(request);
  const bucketKey = createHmac('sha256', secret)
    .update(`${options.scope}\0${options.shopId}\0${identity}`)
    .digest('hex');

  const { data, error } = await calendarDatabase().rpc('consume_api_rate_limit', {
    p_bucket_key: bucketKey,
    p_window_seconds: options.windowSeconds,
    p_max_hits: options.maxHits,
  });
  if (error || typeof data !== 'boolean') {
    // Do not silently turn off the protection if the required migration was
    // not applied. The caller returns 503 until storage is ready.
    console.error('[security] rate limit storage unavailable:', error?.code ?? 'invalid response');
    throw new RateLimitUnavailableError();
  }
  return data;
}

export function rateLimitedResponse(retryAfterSeconds: number) {
  return Response.json(
    { error: 'Muitas tentativas. Aguarde um pouco e tente novamente.' },
    { status: 429, headers: { 'Retry-After': String(retryAfterSeconds), 'Cache-Control': 'no-store' } },
  );
}
