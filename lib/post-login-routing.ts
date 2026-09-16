import type { User, UserRole } from './auth-types';
import { DEFAULT_SHOP_SLUG_FALLBACK } from './config';

// Single source of truth for where each user lands after login. Used by the
// OAuth callback (server) and the login form (browser) so both always agree.
export function resolvePostLoginPath(
  user: Pick<User, 'role' | 'status' | 'barbershopId'>,
  redirectTo?: string | null,
): string {
  if (redirectTo) return redirectTo;
  if (user.role === 'client') return `/agendar/${DEFAULT_SHOP_SLUG_FALLBACK}`;
  if (user.status === 'pending') return '/aguardando-aprovacao';
  if (!user.barbershopId) return '/criar-barbearia';
  return '/admin/dashboard';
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
