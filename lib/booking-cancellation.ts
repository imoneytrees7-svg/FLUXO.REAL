import { createHmac, timingSafeEqual } from 'node:crypto';

const CANCELLATION_NOTICE_HOURS = 3;
const TOKEN_RE = /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.([A-Za-z0-9_-]{43})$/i;

function signingKey(): string | null {
  const key = process.env.BOOKING_CANCELLATION_SECRET;
  return key && key.length >= 32 ? key : null;
}

function signature(bookingId: string, key: string): string {
  return createHmac('sha256', key).update(`fluxo-real:cancel:${bookingId}`).digest('base64url');
}

export function createCancellationToken(bookingId: string): string | null {
  const key = signingKey();
  return key ? `${bookingId}.${signature(bookingId, key)}` : null;
}

export function verifyCancellationToken(token: string): string | null {
  const key = signingKey();
  const match = key && TOKEN_RE.exec(token);
  if (!key || !match) return null;
  const received = Buffer.from(match[2]);
  const expected = Buffer.from(signature(match[1].toLowerCase(), key));
  return received.length === expected.length && timingSafeEqual(received, expected)
    ? match[1].toLowerCase() : null;
}

export function cancellationDeadline(dateIso: string, time: string): Date {
  const start = new Date(`${dateIso}T${time}:00-03:00`);
  return new Date(start.getTime() - CANCELLATION_NOTICE_HOURS * 60 * 60_000);
}

export function cancellationNoticeHours(): number {
  return CANCELLATION_NOTICE_HOURS;
}
