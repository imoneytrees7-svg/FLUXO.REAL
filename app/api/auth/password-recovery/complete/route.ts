import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getRecoveryAdmin, isSameOriginRequest, isStrongPassword, normalizeRecoveryEmail, recoveryDigest } from '@/lib/password-recovery-server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const bodySchema = z.object({
  email: z.string().trim().email().max(254),
  resetToken: z.string().min(40).max(100),
  password: z.string().min(8).max(128),
});

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ message: 'Origem da solicitação inválida.' }, { status: 403 });
  }
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ message: 'Dados inválidos. Solicite um novo código.' }, { status: 400 });
  }
  if (!isStrongPassword(parsed.data.password)) {
    return NextResponse.json({ message: 'A senha deve ter 8 caracteres, maiúscula, minúscula, número e símbolo.' }, { status: 400 });
  }

  try {
    const email = normalizeRecoveryEmail(parsed.data.email);
    const emailHash = recoveryDigest('email', email);
    const admin = getRecoveryAdmin();
    const { data: userId, error: consumeError } = await admin.rpc('password_recovery_consume_reset_token', {
      p_email_hash: emailHash,
      p_reset_token_hash: recoveryDigest(`reset:${emailHash}`, parsed.data.resetToken),
    });
    if (consumeError) throw consumeError;
    if (!userId) return NextResponse.json({ message: 'A validação expirou ou a conta não está confirmada. Confirme o e-mail e solicite um novo código.' }, { status: 400 });

    // Recheck the same confirmed account and address before changing credentials.
    const { data: userResult, error: userLookupError } = await admin.auth.admin.getUserById(userId);
    const account = userResult.user;
    if (
      userLookupError
      || !account
      || !account.email_confirmed_at
      || normalizeRecoveryEmail(account.email ?? '') !== email
    ) {
      console.error('[password-recovery] Conta não elegível para redefinição:', userLookupError?.code ?? 'not_confirmed_or_mismatch');
      return NextResponse.json({ message: 'Não foi possível validar a conta. Confirme o e-mail e solicite um novo código.' }, { status: 400 });
    }

    const { error: updateError } = await admin.auth.admin.updateUserById(userId, { password: parsed.data.password });
    if (updateError) {
      console.error('[password-recovery] Atualização de senha recusada:', updateError.code ?? 'auth_error');
      return NextResponse.json({ message: 'Não foi possível atualizar a senha. Solicite um novo código e tente novamente.' }, { status: 400 });
    }

    await admin.from('password_recovery_challenges').delete().eq('email_hash', emailHash);
    return NextResponse.json({ message: 'Senha atualizada. Entre novamente com a nova senha.' }, { headers: { 'Cache-Control': 'no-store, max-age=0' } });
  } catch (error) {
    console.error('[password-recovery] Conclusão não pôde ser processada:', error instanceof Error ? error.name : 'unknown');
    return NextResponse.json({ message: 'Não foi possível atualizar a senha. Solicite um novo código.' }, { status: 503 });
  }
}
