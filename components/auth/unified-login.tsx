'use client';

import { useState, useEffect, FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Mail, Lock, Eye, EyeOff, Loader2, User as UserIcon, Scissors, Ticket } from 'lucide-react';
import { FluxoRealLogo } from '@/components/brand/fluxo-real-logo';
import { cn } from '@/lib/utils';
import { loginWithEmail, signUpWithEmail, loginWithGoogle, getSessionUser, resendConfirmation, requestPasswordRecovery, isMockMode } from '@/lib/auth-service';
import { resolvePostLoginPath } from '@/lib/post-login-routing';
import { USE_MOCK_DATA } from '@/lib/config';
import { isPlatformAdmin } from '@/lib/platform-admin';
import type { UserRole } from '@/lib/auth-types';

type Tab = 'signin' | 'signup';
type AccountType = 'owner' | 'client';

export function UnifiedLogin({
  redirectTo,
  manual = false,
  presetAccountType,
}: {
  redirectTo?: string | null;
  manual?: boolean;
  presetAccountType?: AccountType;
}) {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>('signin');
  const [accountType, setAccountType] = useState<AccountType>(presetAccountType ?? 'client');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  const [googleLoading, setGoogleLoading] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('error') === 'oauth') {
      const reason = params.get('reason');
      const messages: Record<string, string> = {
        no_code:
          'O Google não devolveu o código de autorização. Confira se a URL de retorno do Google Cloud aponta para o callback do Supabase.',
        env_missing:
          'Configuração ausente no servidor (variáveis do Supabase). Confirme as variáveis NEXT_PUBLIC_* na Vercel para o ambiente Production e faça o redeploy.',
        exchange_failed:
          'Falha na troca do código de login com o Google. Detalhe técnico: ' +
          (params.get('detail') ?? 'não informado — verifique os registros do servidor.'),
        no_user:
          'A sessão foi criada, mas não foi possível ler o usuário. Tente novamente em instantes.',
        unexpected:
          'Erro inesperado no retorno do login com Google. Veja os registros do servidor para o detalhe técnico.',
        profile_missing:
          'Sua conta Google foi autenticada, mas o perfil Fluxo Real não foi localizado. Entre em contato com o suporte para corrigir o cadastro antes de tentar novamente.',
      };
      setError(messages[reason ?? ''] ?? 'Não foi possível concluir o login com o Google. Tente novamente.');
      window.history.replaceState(null, '', window.location.pathname);
    }
  }, []);

  useEffect(() => {
    // Keep the login form visible after the onboarding sign-out action.
    if (manual) return;
    void getSessionUser().then(async (user) => {
      console.log('[login] Sessão detectada no /login:', user ? { role: user.role, status: user.status, barbershopId: user.barbershopId } : null);
      if (!user) return;
      if (user.status === 'disabled') {
        setError('Esta conta está desativada. Entre em contato com o suporte.');
        return;
      }
      if (await isPlatformAdmin(user.id)) {
        router.replace('/admin/sistema');
        router.refresh();
        return;
      }
      router.replace(resolvePostLoginPath(user, redirectTo));
      router.refresh();
    });
  }, [router, redirectTo, manual]);

  const handleGoogle = async () => {
    setError('');
    setInfo('');
    setGoogleLoading(true);
    try {
      await loginWithGoogle(tab === 'signup' ? accountType : undefined);
    } catch (err) {
      const shape = err as { message?: string };
      setError(shape?.message || 'Não foi possível iniciar o login com Google.');
      setGoogleLoading(false);
    }
  };

  const handlePasswordRecovery = async () => {
    setError('');
    setInfo('');
    setLoading(true);
    try {
      await requestPasswordRecovery(email);
      setInfo('Se este e-mail estiver cadastrado, enviaremos um link para redefinir a senha. Verifique também o spam.');
    } catch (err) {
      const shape = err as { message?: string };
      setError(shape?.message || 'Não foi possível enviar o link de recuperação.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setInfo('');
    setLoading(true);

    try {
      if (tab === 'signin') {
        const user = await loginWithEmail(email, password);
        if (user.status === 'disabled') throw new Error('Esta conta está desativada.');
        if (await isPlatformAdmin(user.id)) {
          window.location.assign('/admin/sistema');
          return;
        }
        window.location.assign(resolvePostLoginPath(user, redirectTo));
      } else {
        const role: UserRole = accountType === 'owner' && inviteCode.trim() ? 'staff' : accountType;
        const { user } = await signUpWithEmail(
          email,
          password,
          name || email.split('@')[0],
          role,
        );

        // Email confirmation may leave signUp without a session. The pending
        // page lets staff enter the invite after confirming the email and signing in.
        if (!(await getSessionUser())) {
          setTab('signin');
          setInfo(role === 'staff'
            ? 'Conta criada. Confirme seu e-mail, faça login e informe novamente o código de convite para entrar na equipe.'
            : 'Verifique seu e-mail e a pasta de spam. Se já possui conta, entre com a forma usada no cadastro (Google ou senha).');
          return;
        }

        if (role === 'staff') {
          const { redeemStaffInvite } = await import('@/lib/auth-service');
          const redeemed = await redeemStaffInvite(inviteCode);
          if (redeemed) {
            router.replace('/admin/dashboard');
            router.refresh();
            return;
          }
          // Invalid or expired codes can be retried on the pending page.
          router.replace('/aguardando-aprovacao');
          router.refresh();
          return;
        }

        window.location.assign(resolvePostLoginPath(user, redirectTo));
      }
    } catch (err) {
      const shape = err as { message?: string };
      setError(shape?.message || 'Ocorreu um erro. Tente novamente.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative min-h-screen flex items-center justify-center bg-chumbo-900 px-4 py-12">
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -top-40 -right-40 h-96 w-96 rounded-full bg-couro-600/10 blur-3xl" />
        <div className="absolute -bottom-40 -left-40 h-96 w-96 rounded-full bg-couro-600/5 blur-3xl" />
      </div>

      <div className="relative w-full max-w-md">
        <div className="rounded-2xl border border-chumbo-700 bg-chumbo-800 p-8 shadow-card animate-fade-in-up">
          <div className="mb-6 flex flex-col items-center text-center">
            <h1 className="font-display text-2xl font-800 text-white tracking-tight">
              <FluxoRealLogo className="text-2xl" />
            </h1>
            <p className="mt-1 text-sm text-zinc-400">
              Gestão Financeira
            </p>
          </div>

          <div className="mb-6 flex rounded-lg border border-chumbo-700 bg-chumbo-900 p-1">
            <button
              type="button"
              onClick={() => { setTab('signin'); setError(''); setInfo(''); }}
              className={cn(
                'flex-1 rounded-md py-2 text-sm font-semibold transition-colors',
                tab === 'signin'
                  ? 'bg-couro-600 text-white'
                  : 'text-zinc-400 hover:text-zinc-200',
              )}
            >
              Entrar
            </button>
            <button
              type="button"
              onClick={() => { setTab('signup'); setError(''); setInfo(''); }}
              className={cn(
                'flex-1 rounded-md py-2 text-sm font-semibold transition-colors',
                tab === 'signup'
                  ? 'bg-couro-600 text-white'
                  : 'text-zinc-400 hover:text-zinc-200',
              )}
            >
              Criar Conta
            </button>
          </div>

          {tab === 'signup' && (
            <div className="mb-4">
              <label className="mb-1.5 block text-sm font-medium text-zinc-300">
                Tipo de conta
              </label>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setAccountType('client')}
                  className={cn(
                    'flex flex-1 items-center justify-center gap-2 rounded-lg border py-2.5 text-sm font-medium transition-colors',
                    accountType === 'client'
                      ? 'border-couro-500 bg-couro-600/15 text-couro-300'
                      : 'border-chumbo-700 bg-chumbo-900 text-zinc-400 hover:text-zinc-200',
                  )}
                >
                  <UserIcon className="h-4 w-4" />
                  Cliente
                </button>
                <button
                  type="button"
                  onClick={() => setAccountType('owner')}
                  className={cn(
                    'flex flex-1 items-center justify-center gap-2 rounded-lg border py-2.5 text-sm font-medium transition-colors',
                    accountType === 'owner'
                      ? 'border-couro-500 bg-couro-600/15 text-couro-300'
                      : 'border-chumbo-700 bg-chumbo-900 text-zinc-400 hover:text-zinc-200',
                  )}
                >
                  <Scissors className="h-4 w-4" />
                  Barbeiro / Admin
                </button>
              </div>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {tab === 'signup' && (
              <>
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-zinc-300">
                    Nome
                  </label>
                  <div className="relative">
                    <UserIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Seu nome"
                      className="w-full rounded-lg border border-chumbo-700 bg-chumbo-900 py-2.5 pl-10 pr-3 text-sm text-zinc-100 placeholder:text-zinc-600 outline-none transition-colors focus:border-couro-500 focus:ring-1 focus:ring-couro-500"
                    />
                  </div>
                </div>

                {accountType === 'owner' && (
                  <div>
                    <label className="mb-1.5 block text-sm font-medium text-zinc-300">
                      Código de convite da equipe <span className="text-zinc-500">(opcional)</span>
                    </label>
                    <div className="relative">
                      <Ticket className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                      <input
                        type="text"
                        value={inviteCode}
                        onChange={(e) => setInviteCode(e.target.value)}
                        placeholder="FR-XXXX-XXXX"
                        className="w-full rounded-lg border border-chumbo-700 bg-chumbo-900 py-2.5 pl-10 pr-3 text-sm uppercase text-zinc-100 placeholder:text-zinc-600 outline-none transition-colors focus:border-couro-500 focus:ring-1 focus:ring-couro-500"
                      />
                    </div>
                    <p className="mt-1 text-[11px] text-zinc-500">
                      Com um convite válido você entra direto na equipe da barbearia.
                    </p>
                  </div>
                )}
              </>
            )}

            <div>
              <label className="mb-1.5 block text-sm font-medium text-zinc-300">
                E-mail
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="voce@barbearia.com"
                  className="w-full rounded-lg border border-chumbo-700 bg-chumbo-900 py-2.5 pl-10 pr-3 text-sm text-zinc-100 placeholder:text-zinc-600 outline-none transition-colors focus:border-couro-500 focus:ring-1 focus:ring-couro-500"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium text-zinc-300">
                Senha
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  minLength={6}
                  className="w-full rounded-lg border border-chumbo-700 bg-chumbo-900 py-2.5 pl-10 pr-10 text-sm text-zinc-100 placeholder:text-zinc-600 outline-none transition-colors focus:border-couro-500 focus:ring-1 focus:ring-couro-500"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500 transition-colors hover:text-zinc-300"
                  aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {tab === 'signin' && !isMockMode() && (
              <div className="text-right">
                <button
                  type="button"
                  onClick={() => void handlePasswordRecovery()}
                  disabled={loading || !email.trim()}
                  className="text-sm text-couro-400 transition-colors hover:text-couro-300 disabled:opacity-50"
                >
                  Esqueci minha senha
                </button>
              </div>
            )}

            {error && (
              <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs font-medium text-red-400">
                {error}
              </p>
            )}
            <button type="button" disabled={loading || !email.trim()} className="text-sm text-couro-400 disabled:opacity-50" onClick={async () => {
              setLoading(true); setError(''); setInfo('');
              try {
                await resendConfirmation(email);
                setInfo('Se houver confirmação pendente para este e-mail, você receberá as instruções. Verifique também o spam.');
              } catch (err) { setError((err as Error).message || 'Não foi possível reenviar.'); }
              finally { setLoading(false); }
            }}>Reenviar confirmação de e-mail</button>
            {info && (
              <p className="rounded-lg border border-couro-500/30 bg-couro-600/10 px-3 py-2 text-xs font-medium text-couro-300">
                {info}
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-couro-600 py-3 text-sm font-semibold text-white transition-colors hover:bg-couro-700 disabled:opacity-70"
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Aguarde...
                </>
              ) : tab === 'signin' ? (
                'Entrar'
              ) : (
                'Criar Conta'
              )}
            </button>
          </form>

          {!isMockMode() && (
            <button
              type="button"
              onClick={() => void handleGoogle()}
              disabled={googleLoading || (tab === 'signup' && accountType === 'owner' && Boolean(inviteCode.trim()))}
              className="mt-4 flex w-full items-center justify-center gap-2.5 rounded-lg border border-chumbo-700 bg-chumbo-900 py-2.5 text-sm font-medium text-zinc-200 transition-colors hover:bg-chumbo-700 hover:text-white disabled:opacity-70"
            >
              {googleLoading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#EA4335"
                    d="M12 5.04c1.62 0 3.06.56 4.2 1.64l3.12-3.12C17.46 1.8 14.96.72 12 .72 7.44.72 3.56 3.36 1.68 7.16l3.66 2.84C6.24 7.12 8.88 5.04 12 5.04z"
                  />
                  <path
                    fill="#4285F4"
                    d="M23.28 12.26c0-.8-.08-1.56-.2-2.26H12v4.52h6.34c-.28 1.48-1.1 2.74-2.36 3.58l3.62 2.8c2.12-1.96 3.68-4.84 3.68-8.64z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.34 14.32c-.24-.72-.38-1.5-.38-2.32s.14-1.6.38-2.32L1.68 6.84C.9 8.44.44 10.16.44 12s.46 3.56 1.24 5.16l3.66-2.84z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 23.28c3.04 0 5.58-1 7.44-2.72l-3.62-2.8c-1 .68-2.3 1.08-3.82 1.08-3.12 0-5.76-2.08-6.66-4.96l-3.66 2.84c1.88 3.8 5.76 6.56 10.32 6.56z"
                  />
                </svg>
              )}
              {tab === 'signup' && accountType === 'owner' && inviteCode.trim() ? 'Para usar convite, cadastre-se com e-mail' : 'Entrar com Google'}
            </button>
          )}
        </div>

        <p className="mt-6 text-center text-xs text-zinc-500">
          {tab === 'signin' ? (
            <>
              Ainda não tem conta?{' '}
              <button
                onClick={() => { setTab('signup'); setError(''); }}
                className="font-medium text-couro-300 transition-colors hover:text-couro-500"
              >
                Criar agora
              </button>
            </>
          ) : (
            <>
              Já tem conta?{' '}
              <button
                onClick={() => { setTab('signin'); setError(''); }}
                className="font-medium text-couro-300 transition-colors hover:text-couro-500"
              >
                Fazer login
              </button>
            </>
          )}
        </p>

        {USE_MOCK_DATA && (
          <div className="mt-4 rounded-lg border border-chumbo-700 bg-chumbo-800/60 px-4 py-3 text-center text-[11px] leading-relaxed text-zinc-500">
            <p className="font-semibold uppercase tracking-wide text-zinc-400">Modo demonstração</p>
            <p className="mt-1">Administrador: admin@barbearia.com | Senha: admin123</p>
            <p>Cliente: cliente@barbearia.com | Senha: cliente123</p>
          </div>
        )}
      </div>
    </div>
  );
}


