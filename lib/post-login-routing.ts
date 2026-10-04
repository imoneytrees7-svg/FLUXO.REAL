import type { User, UserRole } from './auth-types';

/** Preserve only same-site booking links; no client is sent to a fixed tenant. */
export function safeBookingRedirect(redirectTo?: string | null): string | null {
  if (!redirectTo || !redirectTo.startsWith('/') || redirectTo.startsWith('//')) return null;
  try {
    const target = new URL(redirectTo, 'https://fluxoreal.invalid');
    if (target.origin !== 'https://fluxoreal.invalid') return null;
    const prefix = '/agendar/';
    if (!target.pathname.startsWith(prefix)) return null;
    const slug = target.pathname.slice(prefix.length);
    if (!/^[a-z0-9][a-z0-9-]{0,62}$/i.test(slug)) return null;
    const query = new URLSearchParams();
    const vip = target.searchParams.get('vip');
    if (vip && /^[a-z0-9-]{1,80}$/i.test(vip)) query.set('vip', vip);
    if (target.searchParams.get('access') === 'vip') query.set('access', 'vip');
    const queryString = query.toString();
    return `${target.pathname}${queryString ? `?${queryString}` : ''}`;
  } catch {
    return null;
  }
}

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
    return safeBookingRedirect(safeRedirect) ?? '/agendar';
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
