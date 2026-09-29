'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Hourglass, LogOut, MailCheck } from 'lucide-react';
import { getSessionUser, redeemStaffInvite, signOutUser } from '@/lib/auth-service';
import { resolvePostLoginPath } from '@/lib/post-login-routing';
import type { User } from '@/lib/auth-types';

export default function AguardandoAprovacaoPage() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [checking, setChecking] = useState(true);
  const [inviteCode, setInviteCode] = useState('');
  const [redeeming, setRedeeming] = useState(false);
  const [inviteError, setInviteError] = useState('');

  useEffect(() => {
    let attempts = 0;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const check = async () => {
      const u = await getSessionUser();
      setUser(u);
      setChecking(false);
      if (u && (u.status === 'active' || u.role === 'client')) {
        router.replace(u.role === 'client' ? '/agendar/barbearia-navalha' : '/admin/dashboard');
        return;
      }
      attempts += 1;
      if (attempts < 60) timer = setTimeout(check, 5000);
    };

    void check();
    return () => {
      if (timer) clearTimeout(timer);
    };
  }, [router]);

  const handleRedeemInvite = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!inviteCode.trim() || redeeming) return;
    setRedeeming(true);
    setInviteError('');
    try {
      const result = await redeemStaffInvite(inviteCode);
      if (!result) {
        setInviteError('Convite inválido, expirado ou já utilizado. Solicite um novo código ao proprietário.');
        return;
      }
      const updated = await getSessionUser();
      if (!updated || updated.role !== 'staff' || updated.status !== 'active') {
        setInviteError('Convite aceito, mas a sessão não foi atualizada. Entre novamente.');
        return;
      }
      router.replace(resolvePostLoginPath(updated));
      router.refresh();
    } catch {
      setInviteError('Não foi possível aceitar o convite. Tente novamente.');
    } finally {
      setRedeeming(false);
    }
  };

  const handleSignOut = async () => {
    await signOutUser();
    router.replace('/login');
  };

  if (checking) {
    return <div className="min-h-screen bg-chumbo-950" />;
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-chumbo-950 px-4">
      <div className="w-full max-w-md rounded-2xl border border-chumbo-700 bg-chumbo-900 p-8 text-center shadow-card animate-fade-in-up">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-couro-600/20">
          <Hourglass className="h-7 w-7 text-couro-300" strokeWidth={1.75} />
        </div>
        <h1 className="font-display text-2xl font-800 text-white tracking-tight">
          Aguardando aprovação
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-zinc-400">
          {user?.role === 'staff'
            ? 'Sua conta de profissional aguarda o código de convite da barbearia.'
            : 'Sua conta foi criada, mas ainda precisa ser aprovada pela barbearia antes de acessar o painel.'}
        </p>
        {user?.role === 'staff' && user.status === 'pending' && (
          <form onSubmit={handleRedeemInvite} className="mt-5 space-y-3 text-left">
            <label htmlFor="staff-invite-code" className="block text-xs font-medium text-zinc-300">
              Código de convite da equipe
            </label>
            <input
              id="staff-invite-code"
              type="text"
              required
              autoComplete="off"
              value={inviteCode}
              onChange={(event) => setInviteCode(event.target.value)}
              placeholder="FR-XXXX-XXXX"
              className="w-full rounded-lg border border-chumbo-700 bg-chumbo-950 px-3 py-2.5 text-sm uppercase text-white outline-none focus:border-couro-500"
            />
            {inviteError && <p role="alert" className="text-xs text-red-400">{inviteError}</p>}
            <button type="submit" disabled={redeeming} className="w-full rounded-lg bg-couro-600 py-2.5 text-sm font-semibold text-white disabled:opacity-60">
              {redeeming ? 'Validando convite...' : 'Entrar na equipe'}
            </button>
          </form>
        )}
        <div className="mt-5 flex items-center justify-center gap-2 rounded-lg border border-chumbo-700 bg-chumbo-950 px-4 py-3 text-xs text-zinc-400">
          <MailCheck className="h-4 w-4 shrink-0 text-zinc-500" />
          <span>
            {user?.role === 'staff'
              ? 'Se ainda não recebeu o código, solicite-o ao proprietário da barbearia.'
              : 'Você será liberado automaticamente. Esta página atualiza sozinha — pode deixá-la aberta.'}
          </span>
        </div>
        {user && (
          <p className="mt-3 text-[11px] text-zinc-500">
            Conectado como <span className="text-zinc-300">{user.email}</span>
          </p>
        )}
        <button
          onClick={handleSignOut}
          className="mt-6 flex w-full items-center justify-center gap-2 rounded-lg border border-chumbo-700 py-2.5 text-sm font-semibold text-zinc-300 transition-colors hover:bg-chumbo-800"
        >
          <LogOut className="h-4 w-4" />
          Sair
        </button>
      </div>
    </div>
  );
}
