import type { User, UserRole } from './auth-types';
import { DEFAULT_SHOP_SLUG_FALLBACK } from './config';

// Single source of truth for where each user lands after login. Used by the
// OAuth callback (server) and the login form (browser) so both always agree.
export function resolvePostLoginPath(
  user: Pick<User, 'role' | 'status' | 'barbershopId'>,
  redirectTo?: string | null,
): string {
  // Never let a requested destination override the account's access area.
  const safeRedirect = redirectTo?.startsWith('/') && !redirectTo.startsWith('//')
    ? redirectTo
    : null;
  if (user.status === 'disabled') return '/login';
  if (user.role === 'owner' && !user.barbershopId) return '/criar-barbearia';
  if (user.role === 'client') {
    return safeRedirect?.startsWith('/agendar/')
      ? safeRedirect
      : `/agendar/${DEFAULT_SHOP_SLUG_FALLBACK}`;
  }
  if (user.status === 'pending') return '/aguardando-aprovacao';
  if (!user.barbershopId) return '/aguardando-aprovacao';
  return safeRedirect && !safeRedirect.startsWith('/agendar/')
    && safeRedirect !== '/login' && safeRedirect !== '/entrar'
    ? safeRedirect
    : '/admin/dashboard';
}

export function resolvePostLoginPathByRole(
  role: UserRole,
  status?: User['status'],
  barbershopId?: string,
  redirectTo?: string | null,
): string {
  return resolvePostLoginPath(
    { role, status, barbershopId },
    redirectTo,
  );
}
