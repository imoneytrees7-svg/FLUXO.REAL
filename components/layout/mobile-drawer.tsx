'use client';

import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from '@/components/ui/sheet';
import { Scissors, LifeBuoy } from 'lucide-react';
import { NavList } from '@/components/layout/nav-list';
import { supportNavItem } from '@/components/layout/nav-config';

type MobileDrawerProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

export function MobileDrawer({ open, onOpenChange }: MobileDrawerProps) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="left"
        className="w-72 border-chumbo-700 bg-chumbo-950 p-0"
      >
        {/* Brand */}
        <SheetHeader className="flex items-center gap-3 px-6 h-16 border-b border-chumbo-700 space-y-0 sm:space-y-0 flex-row text-left">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-couro-600">
            <Scissors className="h-5 w-5 text-white" strokeWidth={2} />
          </div>
          <div className="flex flex-col leading-tight">
            <SheetTitle className="font-display text-lg font-800 text-white tracking-tight m-0">
              Fluxo Real
            </SheetTitle>
            <SheetDescription className="text-[11px] text-zinc-500 font-medium tracking-wide uppercase m-0">
              Gestão de Barbearia
            </SheetDescription>
          </div>
        </SheetHeader>

        {/* Full navigation */}
        <div className="px-3 py-5">
          <p className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
            Menu
          </p>
          <NavList onNavigate={() => onOpenChange(false)} />
        </div>

        {/* Support — Fluxo Real WhatsApp */}
        <div className="border-t border-chumbo-700/60 px-3 py-3">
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
      </SheetContent>
    </Sheet>
  );
}
