'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';
import { isActivePath, navForRole } from '@/components/layout/nav-config';
import { getSessionUser } from '@/lib/auth-service';
import { useEffect, useState } from 'react';
import type { User } from '@/lib/auth-types';
import { LayoutDashboard, Calendar, ListOrdered, Users, MoreHorizontal } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

// Label for the "more" entry that opens the full drawer.
const MORE_LABEL = 'Mais';

type BottomItem = {
  label: string;
  href?: string;
  icon: LucideIcon;
  isMore?: boolean;
};

export function BottomNav({ onMore }: { onMore: () => void }) {
  const pathname = usePathname();
  const [user, setUser] = useState<User | null>(null);

  useEffect(() => {
    void getSessionUser().then(setUser);
  }, []);

  const roleItems = navForRole(user?.role ?? 'owner');
  const primaryItems = roleItems.slice(0, 4);
  const bottomItems: BottomItem[] = [
    ...primaryItems.map((i) => ({ label: i.label, href: i.href, icon: i.icon })),
    { label: MORE_LABEL, icon: MoreHorizontal, isMore: true },
  ];

  return (
    <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 border-t border-chumbo-700 bg-chumbo-950/95 backdrop-blur-md pb-[env(safe-area-inset-bottom)]">
      <ul className="flex items-stretch justify-around h-16">
        {bottomItems.map((item) => {
          const active = item.href ? isActivePath(pathname, item.href) : false;
          const Icon = item.icon;
          const content = (
            <>
              <Icon
                className={cn(
                  'h-5 w-5 shrink-0 transition-colors',
                  active ? 'text-couro-300' : 'text-zinc-500'
                )}
                strokeWidth={1.75}
              />
              <span
                className={cn(
                  'mt-0.5 text-[11px] font-medium transition-colors',
                  active ? 'text-couro-300' : 'text-zinc-500'
                )}
              >
                {item.label}
              </span>
            </>
          );

          return (
            <li key={item.label} className="flex-1">
              {item.isMore ? (
                <button
                  onClick={onMore}
                  aria-label="Abrir menu completo"
                  className="flex h-full w-full flex-col items-center justify-center gap-0.5 text-zinc-500 transition-colors hover:text-couro-300"
                >
                  {content}
                </button>
              ) : (
                <Link
                  href={item.href!}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'relative flex h-full w-full flex-col items-center justify-center gap-0.5 transition-colors',
                    active ? 'text-couro-300' : 'text-zinc-500 hover:text-zinc-50'
                  )}
                >
                  {/* Top accent for active */}
                  <span
                    className={cn(
                      'absolute top-0 h-0.5 w-8 rounded-b-full bg-couro-500 transition-opacity',
                      active ? 'opacity-100' : 'opacity-0'
                    )}
                  />
                  {content}
                </Link>
              )}
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
