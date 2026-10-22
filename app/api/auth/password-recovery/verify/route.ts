import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createResetToken, getRecoveryAdmin, isSameOriginRequest, normalizeRecoveryEmail, recoveryDigest } from '@/lib/password-recovery-server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const bodySchema = z.object({ email: z.string().trim().email().max(254), code: z.string().regex(/^\d{6}$/) });

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ message: 'Origem da solicitação inválida.' }, { status: 403 });
  }
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ message: 'Código inválido ou expirado.' }, { status: 400 });

  try {
    const email = normalizeRecoveryEmail(parsed.data.email);
    const emailHash = recoveryDigest('email', email);
    const resetToken = createResetToken();
    const admin = getRecoveryAdmin();
    const { data, error } = await admin.rpc('password_recovery_verify_code', {
      p_email_hash: emailHash,
      p_otp_hash: recoveryDigest(`otp:${emailHash}`, parsed.data.code),
      p_reset_token_hash: recoveryDigest(`reset:${emailHash}`, resetToken),
    });
    if (error) throw error;
    if (data !== 'verified') {
      const coolingDown = data === 'cooldown';
      return NextResponse.json({
        message: coolingDown
          ? 'Muitas tentativas. Aguarde 15 minutos e solicite um novo código.'
          : 'Código inválido ou expirado. Confira o código ou solicite outro.',
      }, { status: coolingDown ? 429 : 400, headers: { 'Cache-Control': 'no-store, max-age=0' } });
    }
    return NextResponse.json({ resetToken }, { headers: { 'Cache-Control': 'no-store, max-age=0' } });
  } catch (error) {
    console.error('[password-recovery] Verificação não pôde ser processada:', error instanceof Error ? error.name : 'unknown');
    return NextResponse.json({ message: 'Não foi possível validar o código. Tente novamente.' }, { status: 503 });
  }
}
