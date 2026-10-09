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

function recoveryEmailHtml(code: string) {
  const heroImage = 'https://fluxoreal.net.br/email-assets/barbershop-header.jpg';

  return `<!doctype html>
<html lang="pt-BR">
  <head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Redefinição de senha | Fluxo Real</title></head>
  <body style="margin:0;padding:0;background:#11100f;color:#f5f2ed;font-family:Arial,Helvetica,sans-serif;-webkit-text-size-adjust:100%;">
    <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">Seu código Fluxo Real é ${code}. Ele expira em 10 minutos.</div>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="width:100%;background:#11100f;border-collapse:collapse;">
      <tr><td align="center" style="padding:28px 12px;">
        <table role="presentation" width="600" cellspacing="0" cellpadding="0" border="0" style="width:100%;max-width:600px;background:#181512;border:1px solid #3b3028;border-radius:14px;overflow:hidden;border-collapse:separate;">
          <tr><td style="padding:0;line-height:0;background:#181512;">
            <img src="${heroImage}" width="600" alt="Interior acolhedor de uma barbearia contemporânea" style="display:block;width:100%;max-width:600px;height:auto;border:0;outline:none;text-decoration:none;">
          </td></tr>
          <tr><td style="padding:24px 32px 0;background:#181512;">
            <div style="font-family:Georgia,'Times New Roman',serif;font-size:23px;line-height:30px;font-weight:700;letter-spacing:-.4px;color:#ffffff;"><span style="color:#ffffff;">Flu</span><span style="font-family:Arial,Helvetica,sans-serif;font-size:18px;color:#e8ad52;">&#x2702;&#xfe0e;</span><span style="color:#ffffff;">o </span><span style="color:#e8ad52;">Real</span></div>
            <div style="padding-top:9px;font-size:10px;line-height:16px;font-weight:bold;letter-spacing:2px;color:#d2a15b;">SEGURANÇA DA SUA CONTA</div>
          </td></tr>
          <tr><td style="padding:18px 32px 0;background:#181512;">
            <h1 style="margin:0;color:#ffffff;font-size:25px;line-height:32px;font-weight:700;">Redefinição de senha</h1>
            <p style="margin:13px 0 0;color:#e7e1d9;font-size:16px;line-height:25px;">Recebemos uma solicitação para redefinir a senha da sua conta Fluxo Real. Use o código abaixo para continuar.</p>
          </td></tr>
          <tr><td align="center" style="padding:24px 32px 0;background:#181512;">
            <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="border-collapse:separate;">
              <tr><td align="center" style="padding:16px 24px;background:#f5c84c;border:1px solid #ffda72;border-radius:10px;color:#17130d;font-family:'Courier New',Courier,monospace;font-size:32px;line-height:40px;font-weight:700;letter-spacing:8px;">${code}</td></tr>
            </table>
            <p style="margin:12px 0 0;color:#cfc7bc;font-size:13px;line-height:20px;">Digite este código na tela de recuperação de senha.</p>
          </td></tr>
          <tr><td style="padding:23px 32px 0;background:#181512;">
            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="width:100%;border-collapse:collapse;">
              <tr><td style="padding:14px 16px;border-left:3px solid #d5a44f;background:#211d19;color:#f0d9a8;font-size:14px;line-height:21px;">Este código é válido por <strong>10 minutos</strong>.</td></tr>
            </table>
            <p style="margin:18px 0 0;color:#d4cec6;font-size:14px;line-height:22px;">Se você não solicitou a alteração, ignore esta mensagem. Sua senha não será alterada sem a validação do código.</p>
          </td></tr>
          <tr><td style="padding:26px 32px 25px;background:#181512;">
            <div style="height:1px;background:#3b3028;font-size:1px;line-height:1px;">&nbsp;</div>
            <p style="margin:17px 0 0;color:#b2aaa0;font-size:12px;line-height:19px;">Fluxo Real · Gestão Financeira<br>Mensagem automática de segurança. Não compartilhe este código.</p>
            <p style="margin:8px 0 0;color:#8e857b;font-size:11px;line-height:17px;">© ${new Date().getFullYear()} Fluxo Real</p>
          </td></tr>
        </table>
      </td></tr>
    </table>
  </body>
</html>`;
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
      text: `Fluxo Real — Redefinição de senha\n\nRecebemos uma solicitação para redefinir a senha da sua conta.\n\nSeu código é: ${code}\n\nEle expira em 10 minutos. Digite-o na tela de recuperação de senha. Se você não solicitou a alteração, ignore esta mensagem.`,
      html: recoveryEmailHtml(code),
    }),
    signal: AbortSignal.timeout(10_000),
    cache: 'no-store',
  });
  return response;
}
