'use client';

import { useEffect, useState } from 'react';
import { LifeBuoy, CreditCard } from 'lucide-react';
import { FluxoRealLogo } from '@/components/brand/fluxo-real-logo';
import { NavList } from '@/components/layout/nav-list';
import { supportNavItem } from '@/components/layout/nav-config';
import { getSessionUser } from '@/lib/auth-service';
import { ROLE_LABELS, isOwner, isBackofficeRole } from '@/lib/auth-types';
import type { User } from '@/lib/auth-types';
import { cn } from '@/lib/utils';

export function Sidebar() {
  const [user, setUser] = useState<User | null>(null);

  useEffect(() => {
    void getSessionUser().then(setUser);
  }, []);

  const showBadge = user !== null && isBackofficeRole(user.role);

  return (
    <aside className="hidden lg:flex h-screen w-64 flex-col border-r border-chumbo-700 bg-chumbo-950 fixed inset-y-0 left-0 z-30">
      {/* Brand */}
      <div className="flex items-center gap-3 px-6 h-16 border-b border-chumbo-700">
        <div className="flex flex-col leading-tight">
          <FluxoRealLogo className="text-lg" />
          <span className="text-[11px] text-zinc-500 font-medium tracking-wide uppercase">
            Gestão Financeira
          </span>
        </div>
      </div>

      {/* Role badge */}
      {showBadge && (
        <div className="px-6 pt-4">
          <span
            className={cn(
              'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider',
              isOwner(user.role)
                ? 'bg-couro-600/20 text-couro-300'
                : 'bg-sky-500/15 text-sky-300',
            )}
          >
            <span
              className={cn(
                'h-1.5 w-1.5 rounded-full',
                isOwner(user.role) ? 'bg-couro-400' : 'bg-sky-400',
              )}
            />
            {ROLE_LABELS[user.role]}
          </span>
        </div>
      )}

      {/* Navigation */}
      <div className="flex-1 overflow-y-auto scrollbar-chumbo px-3 py-5">
        <p className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
          Menu
        </p>
        <NavList />
      </div>

      {/* Support — Fluxo Real WhatsApp */}
      <div className="border-t border-chumbo-700/60 p-3">
        <a
          href={supportNavItem.href}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-zinc-400 transition-colors hover:bg-couro-600/10 hover:text-couro-300"
        >
          <LifeBuoy className="h-5 w-5 shrink-0 text-zinc-500" strokeWidth={1.75} />
          Suporte e Dúvidas
        </a>
      </div>

      {/* Billing status — checkout intentionally remains disabled during testing. */}
      <div className="p-3">
        <div className="rounded-xl border border-chumbo-700 bg-gradient-to-br from-chumbo-800 to-chumbo-900 p-4">
          <div className="flex items-center gap-2 text-zinc-200">
            <CreditCard className="h-4 w-4 text-couro-300" aria-hidden="true" />
            <p className="text-sm font-semibold">Assinaturas</p>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-zinc-400">
            A contratação dos planos será liberada após a fase de testes.
          </p>
          <span className="mt-3 inline-flex items-center gap-2 rounded-full border border-amber-400/20 bg-amber-400/10 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-amber-200">
            <span className="h-1.5 w-1.5 rounded-full bg-amber-300" aria-hidden="true" /> Cobrança desativada
          </span>
        </div>
      </div>
    </aside>
  );
}
