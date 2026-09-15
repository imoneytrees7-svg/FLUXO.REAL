'use client';

import { useEffect, useState, useRef } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Search, Bell, ChevronDown, LogOut, LifeBuoy, ArrowLeft, LayoutDashboard } from 'lucide-react';
import { cn } from '@/lib/utils';
import { getSessionUser, signOutUser } from '@/lib/auth-service';
import { ROLE_LABELS, isOwner, isBackofficeRole } from '@/lib/auth-types';
import { getShopSettings, subscribeShopSettings } from '@/lib/settings-service';
import { SUPPORT_WHATSAPP_URL } from '@/components/layout/nav-config';
import type { User } from '@/lib/auth-types';

const initialsOf = (name: string) =>
  name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('') || 'U';

export function Header() {
  const router = useRouter();
  const pathname = usePathname();
  const [user, setUser] = useState<User | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const [shopName, setShopName] = useState(getShopSettings().name);

  useEffect(() => subscribeShopSettings(() => setShopName(getShopSettings().name)), []);

  useEffect(() => {
    void getSessionUser().then(setUser);
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const onClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, [menuOpen]);

  const handleSignOut = async () => {
    setMenuOpen(false);
    await signOutUser();
    router.push('/login');
    router.refresh();
  };

  const initials = initialsOf(user?.name ?? 'U');

  return (
    <header className="sticky top-0 z-20 flex h-16 items-center gap-4 border-b border-chumbo-700 bg-chumbo-900/80 px-4 backdrop-blur-md lg:px-8">
      {/* Search — desktop */}
      <div className="hidden md:flex relative flex-1 max-w-md">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
        <input
          type="text"
          placeholder="Buscar clientes, agendamentos..."
          className="w-full rounded-lg border border-chumbo-700 bg-chumbo-800 py-2 pl-9 pr-3 text-sm text-zinc-200 placeholder:text-zinc-500 outline-none transition-colors focus:border-couro-500 focus:ring-1 focus:ring-couro-500"
        />
      </div>

      {/* Mobile spacer to push actions right */}
      <div className="flex-1 md:hidden" />

      <div className="ml-auto flex items-center gap-2">
        {/* Back to dashboard — visible everywhere except the dashboard itself */}
        {pathname !== '/admin/dashboard' && pathname !== '/dashboard' && (
          <Link
            href="/admin/dashboard"
            className="hidden items-center gap-1.5 rounded-lg border border-chumbo-700 px-3 py-2 text-xs font-semibold text-zinc-300 transition-colors hover:border-couro-500 hover:text-couro-300 sm:flex"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Voltar ao Painel
          </Link>
        )}
        {/* Dashboard shortcut on mobile */}
        {pathname !== '/admin/dashboard' && pathname !== '/dashboard' && (
          <Link
            href="/admin/dashboard"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-zinc-300 transition-colors hover:bg-chumbo-800 sm:hidden"
            aria-label="Voltar ao Painel"
          >
            <LayoutDashboard className="h-5 w-5" strokeWidth={1.75} />
          </Link>
        )}

        {/* Notifications */}
        <button className="relative flex h-9 w-9 items-center justify-center rounded-lg text-zinc-300 transition-colors hover:bg-chumbo-800">
          <Bell className="h-5 w-5" strokeWidth={1.75} />
          <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-couro-500 ring-2 ring-chumbo-900" />
        </button>

        {/* User menu */}
        <div className="relative" ref={menuRef}>
          <button
            onClick={() => setMenuOpen((v) => !v)}
            className="flex items-center gap-2 rounded-lg py-1.5 pl-1.5 pr-2 transition-colors hover:bg-chumbo-800"
          >
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-couro-600 text-sm font-semibold text-white">
              {initials}
            </div>
            <div className="hidden sm:flex flex-col items-start leading-tight">
              <span className="text-sm font-medium text-white">{user?.name ?? 'Usuário'}</span>
              {user && isBackofficeRole(user.role) ? (
                <span
                  className={cn(
                    'mt-0.5 rounded-full px-1.5 py-px text-[9px] font-bold uppercase tracking-wide',
                    isOwner(user.role)
                      ? 'bg-couro-600/20 text-couro-300'
                      : 'bg-sky-500/15 text-sky-300',
                  )}
                >
                  {ROLE_LABELS[user.role]}
                </span>
              ) : (
                <span className="text-[11px] text-zinc-500">{shopName}</span>
              )}
            </div>
            <ChevronDown className="hidden sm:block h-4 w-4 text-zinc-500" />
          </button>

          {menuOpen && (
            <div className="absolute right-0 top-full mt-2 w-52 overflow-hidden rounded-lg border border-chumbo-700 bg-chumbo-800 shadow-lg">
              <a
                href={SUPPORT_WHATSAPP_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="flex w-full items-center gap-2 border-b border-chumbo-700 px-4 py-2.5 text-sm font-medium text-zinc-200 transition-colors hover:bg-chumbo-700"
              >
                <LifeBuoy className="h-4 w-4 text-zinc-400" />
                Suporte e Dúvidas
              </a>
              <button
                onClick={handleSignOut}
                className="flex w-full items-center gap-2 px-4 py-2.5 text-sm font-medium text-zinc-200 transition-colors hover:bg-chumbo-700"
              >
                <LogOut className="h-4 w-4 text-zinc-400" />
                Sair
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
