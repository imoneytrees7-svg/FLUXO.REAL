'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { CalendarDays } from 'lucide-react';
import { AdminDashboard } from '@/components/dashboard/admin-dashboard';
import { FluxoRealLogo } from '@/components/brand/fluxo-real-logo';
import { getSessionUser } from '@/lib/auth-service';
import { isBackofficeRole } from '@/lib/auth-types';
import type { User } from '@/lib/auth-types';

export function HomeExperience({ landing }: { landing: React.ReactNode }) {
  const [user, setUser] = useState<User | null | undefined>(undefined);
  useEffect(() => {
    let mounted = true;
    void getSessionUser().then((sessionUser) => {
      if (mounted) setUser(sessionUser);
    }).catch(() => {
      if (mounted) setUser(null);
    });
    return () => { mounted = false; };
  }, []);

  // Keep the public content in the initial HTML so search engines and visitors
  // can read it before the browser resolves the existing Supabase session.
  if (user === undefined || user === null) return <>{landing}</>;
  if (isBackofficeRole(user.role)) return <AdminDashboard />;

  const firstName = user.name?.split(' ')[0] ?? '';
  return (
    <main className="flex min-h-screen items-center justify-center bg-chumbo-950 px-4">
      <div className="w-full max-w-sm rounded-2xl border border-chumbo-700 bg-chumbo-900 p-8 text-center shadow-card">
        <div className="mb-4 text-xl"><FluxoRealLogo /></div>
        <h1 className="font-display text-2xl font-extrabold text-white">Agende na empresa certa</h1>
        <p className="mt-2 text-sm text-zinc-400">
          {firstName ? `Olá, ${firstName}! ` : ''}Abra o link de agendamento compartilhado pela barbearia ou salão.
        </p>
        <Link href="/agendar" className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-couro-600 py-3 text-sm font-semibold text-chumbo-950 hover:bg-couro-500">
          <CalendarDays className="h-4 w-4" /> Informar link da empresa
        </Link>
      </div>
    </main>
  );
}
