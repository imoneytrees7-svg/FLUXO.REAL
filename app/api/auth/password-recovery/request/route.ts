import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import {
  createRecoveryCode,
  assertRecoveryDeliveryReady,
  getRecoveryAdmin,
  isSameOriginRequest,
  normalizeRecoveryEmail,
  recoveryDigest,
  recoveryIpKey,
  sendRecoveryCode,
} from '@/lib/password-recovery-server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const bodySchema = z.object({ email: z.string().trim().email().max(254) });
const genericMessage = 'Se o e-mail estiver cadastrado, você receberá um código.';
const genericResponse = () => NextResponse.json({ message: genericMessage }, {
  status: 202,
  headers: { 'Cache-Control': 'no-store, max-age=0' },
});

export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ message: 'Origem da solicitação inválida.' }, { status: 403 });
  }
  let email = '';
  try {
    const parsed = bodySchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json({ message: 'Informe um e-mail válido.' }, { status: 400 });
    }
    email = normalizeRecoveryEmail(parsed.data.email);

    // A missing provider is a project-wide outage, so detect it before looking
    // up the account and return the same response for every submitted address.
    assertRecoveryDeliveryReady();
    const admin = getRecoveryAdmin();
    const emailHash = recoveryDigest('email', email);
    const { data: allowed, error: limitError } = await admin.rpc('password_recovery_reserve_request', {
      p_email_hash: emailHash,
      p_ip_hash: recoveryIpKey(request),
    });
    if (limitError) {
      console.error('[password-recovery] Limiter indisponível:', limitError.code ?? 'db_error');
      return NextResponse.json({ message: 'Recuperação temporariamente indisponível. Tente novamente mais tarde.' }, { status: 503 });
    }
    if (!allowed) return genericResponse();

    const { data: userId, error: lookupError } = await admin.rpc('password_recovery_lookup_user', { p_email: email });
    if (lookupError) {
      console.error('[password-recovery] Lookup indisponível:', lookupError.code ?? 'db_error');
      return NextResponse.json({ message: 'Recuperação temporariamente indisponível. Tente novamente mais tarde.' }, { status: 503 });
    }
    if (!userId) return genericResponse();

    const code = createRecoveryCode();
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();
    const { error: storeError } = await admin.from('password_recovery_challenges').upsert({
      email_hash: emailHash,
      user_id: userId,
      otp_hash: recoveryDigest(`otp:${emailHash}`, code),
      expires_at: expiresAt,
      failed_attempts: 0,
      cooldown_until: null,
      verified_at: null,
      reset_token_hash: null,
      reset_token_expires_at: null,
      reset_token_consumed_at: null,
      updated_at: new Date().toISOString(),
    }, { onConflict: 'email_hash' });
    if (storeError) {
      console.error('[password-recovery] Não foi possível armazenar o desafio:', storeError.code ?? 'db_error');
      return NextResponse.json({ message: 'Recuperação temporariamente indisponível. Tente novamente mais tarde.' }, { status: 503 });
    }

    try {
      const sent = await sendRecoveryCode(email, code);
      if (!sent.ok) {
        await admin.from('password_recovery_challenges').delete().eq('email_hash', emailHash);
        console.error('[password-recovery] Provedor recusou o envio:', sent.status);
      }
    } catch (error) {
      await admin.from('password_recovery_challenges').delete().eq('email_hash', emailHash);
      console.error('[password-recovery] Falha no provedor de e-mail:', error instanceof Error ? error.name : 'unknown');
    }

    return genericResponse();
  } catch (error) {
    console.error('[password-recovery] Solicitação não pôde ser processada:', error instanceof Error ? error.name : 'unknown');
    return NextResponse.json({ message: 'Recuperação temporariamente indisponível. Tente novamente mais tarde.' }, { status: 503 });
  }
}
