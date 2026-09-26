'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { CalendarDays, Scissors, LayoutDashboard, ArrowRight, LogIn, LifeBuoy } from 'lucide-react';
import { AdminDashboard } from '@/components/dashboard/admin-dashboard';
import { UnifiedLogin } from '@/components/auth/unified-login';
import { getSessionUser } from '@/lib/auth-service';
import { isBackofficeRole } from '@/lib/auth-types';
import { getShopSettings, subscribeShopSettings } from '@/lib/settings-service';
import { SUPPORT_WHATSAPP_URL } from '@/components/layout/nav-config';
import type { User } from '@/lib/auth-types';

// Home without automatic redirects: backoffice sees the dashboard, clients get
// a booking CTA, visitors get the login. The root can never bounce between gates.
export default function HomePage() {
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [shopName, setShopName] = useState(getShopSettings().name);

  useEffect(() => subscribeShopSettings(() => setShopName(getShopSettings().name)), []);

  useEffect(() => {
    void getSessionUser().then((u) => {
      setUser(u);
    });
  }, []);

  if (user === undefined) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-chumbo-900">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-chumbo-700 border-t-couro-500" />
      </div>
    );
  }

  if (user && isBackofficeRole(user.role)) {
    return <AdminDashboard />;
  }

  if (user) {
    const firstName = user.name?.split(' ')[0] ?? '';
    return (
      <div className="flex min-h-screen items-center justify-center bg-chumbo-950 px-4">
        <div className="w-full max-w-sm rounded-2xl border border-chumbo-700 bg-chumbo-900 p-8 text-center shadow-card animate-fade-in-up">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-couro-600 shadow-lg">
            <Scissors className="h-7 w-7 text-white" strokeWidth={2} />
          </div>
          <h1 className="font-display text-2xl font-800 text-white tracking-tight">
            {shopName}
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            {firstName ? `Olá, ${firstName}! ` : ''}Pronto para o seu horário?
          </p>
          <Link
            href="/agendar/barbearia-navalha"
            className="mt-6 flex w-full items-center justify-center gap-2 rounded-lg bg-couro-600 py-3 text-sm font-semibold text-white transition-colors hover:bg-couro-500"
          >
            <CalendarDays className="h-4 w-4" />
            Agendar horário
          </Link>
        </div>
      </div>
    );
  }

  // Visitor landing: clear routes into the system.
  return (
    <div className="flex min-h-screen flex-col bg-chumbo-950">
      <header className="flex items-center justify-between border-b border-chumbo-800 px-6 py-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-couro-600">
            <Scissors className="h-5 w-5 text-white" strokeWidth={2} />
          </div>
          <span className="font-display text-lg font-800 text-white tracking-tight">Fluxo Real</span>
        </div>
        <div className="flex items-center gap-2">
          <Link href="/planos" className="rounded-lg px-3 py-2 text-sm font-semibold text-couro-300 hover:text-white">Planos</Link>
          <Link
            href="/login"
            className="hidden items-center gap-1.5 rounded-lg border border-chumbo-700 px-4 py-2 text-sm font-semibold text-zinc-200 transition-colors hover:border-couro-500 hover:text-couro-300 sm:flex"
          >
            <LogIn className="h-4 w-4" />
            Entrar
          </Link>
          <Link
            href="/login?area=admin"
            className="flex items-center gap-1.5 rounded-lg bg-couro-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-couro-500"
          >
            <LayoutDashboard className="h-4 w-4" />
            Painel do Proprietário
          </Link>
        </div>
      </header>

      <main className="flex flex-1 flex-col items-center justify-center px-6 py-16 text-center">
        <div className="mb-4 inline-flex items-center gap-1.5 rounded-full border border-couro-600/30 bg-couro-600/10 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-couro-300">
          Gestão de Barbearia
        </div>
        <h1 className="max-w-xl font-display text-4xl font-800 text-white tracking-tight sm:text-5xl">
          Seu negócio em fluxo,
          <br />
          do agendamento ao caixa.
        </h1>
        <p className="mt-4 max-w-md text-sm text-zinc-400 sm:text-base">
          Agenda em tempo real, comissões automáticas e fila de espera inteligente — tudo em um só painel.
        </p>
        <div className="mt-8 flex flex-col items-center gap-3 sm:flex-row">
          <Link href="/planos" className="flex items-center gap-2 rounded-lg border border-couro-500 px-6 py-3 text-sm font-semibold text-couro-300 hover:bg-couro-600/10">Ver planos</Link>
          <Link
            href="/login?area=admin"
            className="flex items-center gap-2 rounded-lg bg-couro-600 px-6 py-3 text-sm font-bold text-white transition-colors hover:bg-couro-500"
          >
            Acessar o Painel
            <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            href="/agendar/barbearia-navalha"
            className="flex items-center gap-2 rounded-lg border border-chumbo-700 px-6 py-3 text-sm font-semibold text-zinc-200 transition-colors hover:border-couro-500 hover:text-couro-300"
          >
            <CalendarDays className="h-4 w-4" />
            Agendar um horário
          </Link>
        </div>
      </main>

      <footer className="flex flex-col items-center gap-3 border-t border-chumbo-800 px-6 py-6 sm:flex-row sm:justify-between">
        <p className="text-xs text-zinc-500">© {new Date().getFullYear()} Fluxo Real — Gestão de Barbearia</p>
        <a
          href={SUPPORT_WHATSAPP_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-1.5 text-xs font-semibold text-zinc-400 transition-colors hover:text-couro-300"
        >
          <LifeBuoy className="h-4 w-4" />
          Suporte e Dúvidas
        </a>
      </footer>
    </div>
  );
}
