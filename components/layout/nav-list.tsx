'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';
import {
  navForRole,
  isActivePath,
  supportNavItem,
  type NavItem,
} from '@/components/layout/nav-config';
import { getSessionUser } from '@/lib/auth-service';
import type { User } from '@/lib/auth-types';
import { useEffect, useState } from 'react';

type NavListProps = {
  onNavigate?: () => void;
  className?: string;
  itemClassName?: string;
};

export function NavList({ onNavigate, className, itemClassName }: NavListProps) {
  const pathname = usePathname();
  const [user, setUser] = useState<User | null>(null);

  useEffect(() => {
    void getSessionUser().then(setUser);
  }, []);

  const items = navForRole(user?.role ?? 'owner');

  const renderItem = (item: NavItem) => {
    const active = isActivePath(pathname, item.href);
    const Icon = item.icon;
    return (
      <Link
        key={item.href}
        href={item.href}
        onClick={onNavigate}
        aria-current={active ? 'page' : undefined}
        className={cn(
          'group relative flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-all duration-200',
          active
            ? 'bg-couro-600/15 text-couro-300'
            : 'text-zinc-400 hover:bg-couro-600/10 hover:text-zinc-50',
          itemClassName
        )}
      >
        {/* Left border accent for active state */}
        <span
          className={cn(
            'absolute left-0 top-1/2 h-6 w-1 -translate-y-1/2 rounded-r-full bg-couro-500 transition-opacity duration-200',
            active ? 'opacity-100' : 'opacity-0'
          )}
        />
        <Icon
          className={cn(
            'h-5 w-5 shrink-0 transition-colors',
            active
              ? 'text-couro-300'
              : 'text-zinc-500 group-hover:text-couro-300'
          )}
          strokeWidth={1.75}
        />
        <span className="truncate">{item.label}</span>
      </Link>
    );
  };

  return (
    <nav className={cn('flex flex-col gap-1', className)}>
      {items.map(renderItem)}
      {renderSupport()}
    </nav>
  );

  function renderSupport() {
    const Icon = supportNavItem.icon;
    return (
      <a
        href={supportNavItem.href}
        target="_blank"
        rel="noopener noreferrer"
        className={cn(
          'group mt-2 flex items-center gap-3 rounded-lg border border-chumbo-700/60 px-3 py-2.5 text-sm font-medium text-zinc-400 transition-all duration-200 hover:border-couro-600/40 hover:bg-couro-600/10 hover:text-couro-300',
          itemClassName,
        )}
      >
        <Icon
          className="h-5 w-5 shrink-0 text-zinc-500 transition-colors group-hover:text-couro-300"
          strokeWidth={1.75}
        />
        <span className="truncate">{supportNavItem.label}</span>
      </a>
    );
  }
}
