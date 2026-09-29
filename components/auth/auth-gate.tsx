'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { getSessionUser, getRedirectPathForUser } from '@/lib/auth-service';
import { isBackofficeRole } from '@/lib/auth-types';
import { UnifiedLogin } from '@/components/auth/unified-login';
import { FullScreenLoader } from '@/components/auth/full-screen-loader';
import type { User } from '@/lib/auth-types';

// Blocking auth gate: nothing inside renders until the session is confirmed.
// No session -> unified login screen immediately (no dashboard flash).
export function AuthGate({
  children,
  requireAdmin,
}: {
  children: React.ReactNode;
  requireAdmin: boolean;
}) {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let scope: string | undefined;
    const check = async () => {
      const u = await getSessionUser();
      if (cancelled) return;
      const nextScope = JSON.stringify([u?.id, u?.role, u?.status, u?.barbershopId]);
      if (scope !== undefined && scope !== nextScope) {
        // Discard all module caches after a membership change or revocation.
        window.location.reload();
        return;
      }
      scope = nextScope;
      setUser(u);
      setReady(true);
    };
    const onFocus = () => { void check(); };
    void check();
    const timer = window.setInterval(onFocus, 30000);
    window.addEventListener('focus', onFocus);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      window.removeEventListener('focus', onFocus);
    };
  }, []);

  useEffect(() => {
    if (!ready || !user) return;
    if (user.status === 'disabled' || (requireAdmin && (
      !isBackofficeRole(user.role) || user.status !== 'active' || !user.barbershopId
    ))) {
      router.replace(getRedirectPathForUser(user));
    }
  }, [ready, user, requireAdmin, router]);

  if (!ready) {
    console.log('[gate] AuthGate — aguardando verificação de sessão...');
    return <FullScreenLoader />;
  }

  if (!user) {
    console.log('[gate] AuthGate — sem usuário: exibindo tela de login (esse é o ponto do loop se a sessão existir mas o perfil falhar).');
    return <UnifiedLogin />;
  }

  if (user.status === 'disabled') return <UnifiedLogin />;

  if (user.status === 'pending' && user.role !== 'client') {
    return <FullScreenLoader label="Aguardando aprovação..." />;
  }

  if (requireAdmin && !isBackofficeRole(user.role)) {
    return <FullScreenLoader label="Redirecionando..." />;
  }

  if (requireAdmin && !user.barbershopId) {
    return <FullScreenLoader label="Redirecionando para criação de barbearia..." />;
  }

  return <>{children}</>;
}
