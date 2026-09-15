'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Hourglass, LogOut, MailCheck } from 'lucide-react';
import { getSessionUser, signOutUser } from '@/lib/auth-service';
import type { User } from '@/lib/auth-types';

export default function AguardandoAprovacaoPage() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [checking, setChecking] = useState(true);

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
          Sua conta foi criada, mas ainda precisa ser aprovada pela barbearia
          antes de acessar o painel.
        </p>
        <div className="mt-5 flex items-center justify-center gap-2 rounded-lg border border-chumbo-700 bg-chumbo-950 px-4 py-3 text-xs text-zinc-400">
          <MailCheck className="h-4 w-4 shrink-0 text-zinc-500" />
          <span>
            Você será liberado automaticamente. Esta página atualiza sozinha —
            pode deixá-la aberta.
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
