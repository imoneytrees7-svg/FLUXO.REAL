import {
  LayoutDashboard,
  Calendar,
  ListOrdered,
  Users,
  Megaphone,
  Scissors,
  Settings,
  Link as LinkIcon,
  UserCog,
  Wallet,
  HandCoins,
  Crown,
  Building2,
  LifeBuoy,
  type LucideIcon,
} from 'lucide-react';
import type { UserRole } from '@/lib/auth-types';

export type NavItem = {
  label: string;
  href: string;
  icon: LucideIcon;
  ownerOnly?: boolean;
  staffOnly?: boolean;
  external?: boolean;
};

export const mainNav: NavItem[] = [
  { label: 'Visão Geral', href: '/', icon: LayoutDashboard },
  { label: 'Agenda', href: '/agenda', icon: Calendar },
  { label: 'Fila de Espera', href: '/fila-de-espera', icon: ListOrdered },
  { label: 'Clientes', href: '/clientes', icon: Users },
  { label: 'Marketing', href: '/marketing', icon: Megaphone, ownerOnly: true },
  { label: 'Serviços & Preços', href: '/servicos', icon: Scissors, ownerOnly: true },
  { label: 'Profissionais', href: '/profissionais', icon: UserCog, ownerOnly: true },
  { label: 'Financeiro', href: '/financeiro', icon: Wallet },
  { label: 'Minhas Comissões', href: '/financeiro', icon: HandCoins, staffOnly: true },
  { label: 'Links de Agendamento', href: '/links', icon: LinkIcon, ownerOnly: true },
  { label: 'Plano', href: '/plano', icon: Crown, ownerOnly: true },
  { label: 'Unidades', href: '/unidades', icon: Building2, ownerOnly: true },
  { label: 'Configurações', href: '/configuracoes', icon: Settings, ownerOnly: true },
];

export function navForRole(role: UserRole): NavItem[] {
  if (role === 'owner') return mainNav.filter((i) => !i.staffOnly);
  if (role === 'staff') {
    return mainNav.filter((i) => !i.ownerOnly).map((i) =>
      i.staffOnly ? i : { ...i, href: i.href },
    );
  }
  return mainNav;
}

// Fluxo Real support — opens the direct WhatsApp chat in a new tab.
export const SUPPORT_WHATSAPP_URL = 'https://wa.me/5511999999999?text=' +
  encodeURIComponent('Olá! Preciso de ajuda com o Fluxo Real.');

export const supportNavItem: NavItem = {
  label: 'Suporte e Dúvidas',
  href: SUPPORT_WHATSAPP_URL,
  icon: LifeBuoy,
  external: true,
};

export function isActivePath(pathname: string, href: string): boolean {
  if (href === '/') return pathname === '/';
  return pathname === href || pathname.startsWith(`${href}/`);
}
