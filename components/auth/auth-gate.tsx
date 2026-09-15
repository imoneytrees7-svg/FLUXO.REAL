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
    void getSessionUser().then((u) => {
      if (cancelled) return;
      setUser(u);
      setReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!ready || !user) return;
    if (requireAdmin && !isBackofficeRole(user.role)) {
      router.replace(getRedirectPathForUser(user));
    }
  }, [ready, user, requireAdmin, router]);

  if (!ready) return <FullScreenLoader />;

  if (!user) return <UnifiedLogin />;

  if (user.status === 'pending' && user.role !== 'client') {
    return <FullScreenLoader label="Aguardando aprovação..." />;
  }

  if (requireAdmin && !isBackofficeRole(user.role)) {
    return <FullScreenLoader label="Redirecionando..." />;
  }

  return <>{children}</>;
}
