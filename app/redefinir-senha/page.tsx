'use client';

import { useEffect, useMemo, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { CheckCircle2, Loader2, Lock, Mail } from 'lucide-react';
import { FluxoRealLogo } from '@/components/brand/fluxo-real-logo';
import { InputOTP, InputOTPGroup, InputOTPSlot } from '@/components/ui/input-otp';

type Step = 'request' | 'code' | 'password' | 'success';
type ApiMessage = { message?: string };

const passwordRules = [
  { label: 'Pelo menos 8 caracteres', test: (value: string) => value.length >= 8 },
  { label: 'Uma letra maiúscula', test: (value: string) => /[A-Z]/.test(value) },
  { label: 'Uma letra minúscula', test: (value: string) => /[a-z]/.test(value) },
  { label: 'Um número', test: (value: string) => /\d/.test(value) },
  { label: 'Um símbolo', test: (value: string) => /[^A-Za-z0-9]/.test(value) },
];

export default function RedefinirSenhaPage() {
  const [step, setStep] = useState<Step>('request');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  useEffect(() => {
    if (secondsLeft <= 0) return;
    const timer = window.setTimeout(() => setSecondsLeft((value) => Math.max(0, value - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [secondsLeft]);

  const passwordRuleState = useMemo(
    () => passwordRules.map((rule) => ({ ...rule, valid: rule.test(password) })),
    [password],
  );
  const passwordIsStrong = passwordRuleState.every((rule) => rule.valid);

  async function submitJson(url: string, body: Record<string, string>) {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      cache: 'no-store',
    });
    const result = await response.json().catch(() => ({})) as ApiMessage & { resetToken?: string };
    if (!response.ok) throw new Error(result.message || 'Não foi possível concluir. Tente novamente.');
    return result;
  }

  const handleRequest = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    setInfo('');
    setLoading(true);
    const normalizedEmail = email.trim().toLowerCase();
    try {
      const result = await submitJson('/api/auth/password-recovery/request', { email: normalizedEmail });
      setEmail(normalizedEmail);
      setInfo(result.message || 'Se o e-mail estiver cadastrado, você receberá um código.');
      setCode('');
      setSecondsLeft(60);
      setStep('code');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Recuperação temporariamente indisponível.');
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    if (secondsLeft > 0 || loading) return;
    setError('');
    setLoading(true);
    try {
      const result = await submitJson('/api/auth/password-recovery/request', { email });
      setInfo(result.message || 'Se o e-mail estiver cadastrado, você receberá um código.');
      setSecondsLeft(60);
      setCode('');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Não foi possível solicitar outro código.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerify = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!/^\d{6}$/.test(code)) {
      setError('Digite os seis números do código recebido.');
      return;
    }
    setError('');
    setLoading(true);
    try {
      const result = await submitJson('/api/auth/password-recovery/verify', { email, code });
      if (!result.resetToken) throw new Error('Código inválido ou expirado. Solicite outro código.');
      setResetToken(result.resetToken);
      setPassword('');
      setConfirmation('');
      setInfo('Código validado. Agora escolha uma nova senha.');
      setStep('password');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Código inválido ou expirado.');
      setCode('');
    } finally {
      setLoading(false);
    }
  };

  const handlePasswordUpdate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    if (!passwordIsStrong) {
      setError('A senha ainda não atende a todos os requisitos.');
      return;
    }
    if (password !== confirmation) {
      setError('As senhas não coincidem.');
      return;
    }
    setLoading(true);
    try {
      const result = await submitJson('/api/auth/password-recovery/complete', { email, resetToken, password });
      setInfo(result.message || 'Senha atualizada. Entre novamente com a nova senha.');
      setResetToken('');
      setPassword('');
      setConfirmation('');
      setStep('success');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Não foi possível atualizar a senha.');
    } finally {
      setLoading(false);
    }
  };

  const title = step === 'request' ? 'Recuperar acesso'
    : step === 'code' ? 'Confirme seu e-mail'
      : step === 'password' ? 'Crie uma nova senha'
        : 'Senha atualizada';

  return (
    <main className="flex min-h-screen items-center justify-center bg-chumbo-900 px-4 py-12">
      <section className="w-full max-w-md rounded-2xl border border-chumbo-700 bg-chumbo-800 p-8 shadow-card">
        <header className="mb-7 text-center">
          <div className="mb-2 flex justify-center"><FluxoRealLogo className="text-2xl" /></div>
          <h1 className="font-display text-2xl font-bold text-white">{title}</h1>
          <p className="mt-2 text-sm text-zinc-400">
            {step === 'request' && 'Informe seu e-mail para receber um código de verificação.'}
            {step === 'code' && <>Digite o código de seis dígitos enviado para <strong className="font-medium text-zinc-300">{email}</strong>.</>}
            {step === 'password' && 'O código foi validado. Escolha uma senha segura para sua conta.'}
            {step === 'success' && 'Senha alterada. As sessões anteriores são encerradas pelo Auth; tokens de acesso já emitidos podem continuar válidos até o vencimento. Entre novamente com a nova senha.'}
          </p>
        </header>

        {info && step !== 'success' && (
          <p role="status" className="mb-4 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-300">{info}</p>
        )}

        {step === 'request' && (
          <form onSubmit={handleRequest} className="space-y-4">
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium text-zinc-300">E-mail</span>
              <span className="relative block">
                <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                <input type="email" required maxLength={254} autoComplete="email" autoFocus value={email} onChange={(event) => setEmail(event.target.value)} className="w-full rounded-lg border border-chumbo-700 bg-chumbo-900 py-2.5 pl-10 pr-3 text-sm text-zinc-100 outline-none focus:border-couro-500 focus:ring-1 focus:ring-couro-500" />
              </span>
            </label>
            <button type="submit" disabled={loading} className="flex w-full items-center justify-center gap-2 rounded-lg bg-couro-600 py-3 text-sm font-semibold text-white hover:bg-couro-700 disabled:opacity-70">
              {loading && <Loader2 className="h-4 w-4 animate-spin" />}{loading ? 'Enviando…' : 'Enviar código'}
            </button>
          </form>
        )}

        {step === 'code' && (
          <form onSubmit={handleVerify} className="space-y-5">
            <div className="flex justify-center">
              <InputOTP aria-label="Código de verificação de seis dígitos" maxLength={6} pattern="[0-9]*" inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(value) => setCode(value.replace(/\D/g, '').slice(0, 6))}>
                <InputOTPGroup className="gap-2">
                  {Array.from({ length: 6 }, (_, index) => <InputOTPSlot key={index} index={index} className="h-12 w-11 rounded-lg border border-chumbo-600 bg-chumbo-900 text-lg text-white first:rounded-lg" />)}
                </InputOTPGroup>
              </InputOTP>
            </div>
            <button type="submit" disabled={loading || code.length !== 6} className="flex w-full items-center justify-center gap-2 rounded-lg bg-couro-600 py-3 text-sm font-semibold text-white hover:bg-couro-700 disabled:opacity-50">
              {loading && <Loader2 className="h-4 w-4 animate-spin" />}{loading ? 'Validando…' : 'Validar código'}
            </button>
            <button type="button" onClick={() => void handleResend()} disabled={loading || secondsLeft > 0} className="w-full text-sm text-couro-300 disabled:text-zinc-500">
              {secondsLeft > 0 ? `Reenviar código em ${secondsLeft}s` : 'Reenviar código'}
            </button>
            <button type="button" onClick={() => { setError(''); setInfo(''); setStep('request'); setCode(''); }} className="w-full text-sm text-zinc-400 hover:text-white">Usar outro e-mail</button>
          </form>
        )}

        {step === 'password' && (
          <form onSubmit={handlePasswordUpdate} className="space-y-4">
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium text-zinc-300">Nova senha</span>
              <span className="relative block">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                <input type="password" autoComplete="new-password" required maxLength={128} value={password} onChange={(event) => setPassword(event.target.value)} className="w-full rounded-lg border border-chumbo-700 bg-chumbo-900 py-2.5 pl-10 pr-3 text-sm text-zinc-100 outline-none focus:border-couro-500 focus:ring-1 focus:ring-couro-500" />
              </span>
            </label>
            <ul aria-label="Requisitos da senha" className="grid grid-cols-1 gap-1 text-xs sm:grid-cols-2">
              {passwordRuleState.map((rule) => <li key={rule.label} className={rule.valid ? 'text-emerald-400' : 'text-zinc-500'}>{rule.valid ? '✓' : '○'} {rule.label}</li>)}
            </ul>
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium text-zinc-300">Confirmar nova senha</span>
              <span className="relative block">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                <input type="password" autoComplete="new-password" required maxLength={128} value={confirmation} onChange={(event) => setConfirmation(event.target.value)} className="w-full rounded-lg border border-chumbo-700 bg-chumbo-900 py-2.5 pl-10 pr-3 text-sm text-zinc-100 outline-none focus:border-couro-500 focus:ring-1 focus:ring-couro-500" />
              </span>
            </label>
            <button type="submit" disabled={loading || !passwordIsStrong || !confirmation} className="flex w-full items-center justify-center gap-2 rounded-lg bg-couro-600 py-3 text-sm font-semibold text-white hover:bg-couro-700 disabled:opacity-50">
              {loading && <Loader2 className="h-4 w-4 animate-spin" />}{loading ? 'Atualizando…' : 'Salvar nova senha'}
            </button>
          </form>
        )}

        {step === 'success' && (
          <div className="space-y-5 text-center">
            <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-400" />
            <Link href="/login?manual=1" className="block rounded-lg bg-couro-600 py-3 text-sm font-semibold text-white hover:bg-couro-700">Ir para o login</Link>
          </div>
        )}

        {error && <p role="alert" className="mt-4 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">{error}</p>}
        {step !== 'success' && <Link href="/login?manual=1" className="mt-6 block text-center text-sm text-zinc-400 hover:text-white">Voltar ao login</Link>}
      </section>
    </main>
  );
}
