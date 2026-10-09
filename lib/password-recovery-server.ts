import 'server-only';

import { createHmac, randomInt, randomBytes } from 'node:crypto';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

let adminClient: SupabaseClient | null = null;

export function getRecoveryAdmin(): SupabaseClient {
  if (adminClient) return adminClient;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) throw new Error('Password recovery server configuration is incomplete.');
  adminClient = createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
  });
  return adminClient;
}

function recoverySecret(): string {
  const secret = process.env.PASSWORD_RECOVERY_HMAC_SECRET;
  if (!secret || Buffer.byteLength(secret, 'utf8') < 32) {
    throw new Error('Password recovery HMAC secret must be at least 32 bytes.');
  }
  return secret;
}

export function normalizeRecoveryEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function isSameOriginRequest(request: Request): boolean {
  const originHeader = request.headers.get('origin');
  if (!originHeader) return false;

  try {
    const origin = new URL(originHeader);
    const allowedHosts = [
      request.headers.get('x-forwarded-host')?.split(',')[0]?.trim(),
      request.headers.get('host'),
      new URL(request.url).host,
    ].filter((host): host is string => Boolean(host));

    return ['http:', 'https:'].includes(origin.protocol)
      && allowedHosts.some((host) => host.toLowerCase() === origin.host.toLowerCase());
  } catch {
    return false;
  }
}

export function recoveryDigest(purpose: string, value: string): string {
  return createHmac('sha256', recoverySecret()).update(`${purpose}:${value}`).digest('hex');
}

export function createRecoveryCode(): string {
  return randomInt(100_000, 1_000_000).toString();
}

export function createResetToken(): string {
  return randomBytes(32).toString('base64url');
}

export function recoveryIpKey(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  const realIp = request.headers.get('x-real-ip')?.trim();
  return recoveryDigest('ip', realIp || forwarded || 'unknown');
}

export function isStrongPassword(password: string): boolean {
  return password.length >= 8
    && /[A-Z]/.test(password)
    && /[a-z]/.test(password)
    && /\d/.test(password)
    && /[^A-Za-z0-9]/.test(password);
}

export function resendConfiguration() {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.PASSWORD_RECOVERY_FROM_EMAIL;
  if (!apiKey || !from) throw new Error('Password recovery email provider is not configured.');
  return { apiKey, from };
}

export function assertRecoveryDeliveryReady() {
  resendConfiguration();
}

export async function sendRecoveryCode(email: string, code: string) {
  const { apiKey, from } = resendConfiguration();
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from,
      to: [email],
      subject: 'Código para redefinir sua senha | Fluxo Real',
      text: `Seu código de verificação do Fluxo Real é ${code}. Ele expira em 10 minutos. Se você não solicitou a redefinição, ignore este e-mail.`,
      html: `<div style="font-family:Arial,sans-serif;color:#18181b;max-width:520px;margin:auto"><h1 style="font-size:22px">Redefinição de senha</h1><p>Use este código para continuar:</p><p style="font-size:32px;font-weight:700;letter-spacing:8px">${code}</p><p>O código expira em 10 minutos. Se você não solicitou a redefinição, ignore este e-mail.</p><p>Fluxo Real</p></div>`,
    }),
    signal: AbortSignal.timeout(10_000),
    cache: 'no-store',
  });
  return response;
}
