'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { getSessionUser, getRedirectPathForUser } from '@/lib/auth-service';
import { UnifiedLogin } from '@/components/auth/unified-login';
import { FullScreenLoader } from '@/components/auth/full-screen-loader';
import type { User } from '@/lib/auth-types';

const REDIRECT_KEY = 'fluxo-real-redirect';

// Client-area gate: requires any signed-in user; admins are sent to their dashboard.
// The original destination (e.g. /agendar/barbearia-navalha?vip=rafael) is stored so the
// client lands exactly where the shared link pointed after signing in.
export function ClientGate({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [redirectTo, setRedirectTo] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void getSessionUser().then((u) => {
      if (cancelled) return;
      setUser(u);
      if (!u) {
        const dest = window.location.pathname + window.location.search;
        try {
          sessionStorage.setItem(REDIRECT_KEY, dest);
        } catch {}
        setRedirectTo(dest);
      } else {
        try {
          sessionStorage.removeItem(REDIRECT_KEY);
        } catch {}
      }
      setReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!ready || !user) return;
    if (user.role !== 'client') {
      router.replace(getRedirectPathForUser(user));
    }
  }, [ready, user, router]);

  if (!ready) return <FullScreenLoader />;

  if (!user) return <UnifiedLogin redirectTo={redirectTo} />;

  if (user.role !== 'client') {
    return <FullScreenLoader label="Redirecionando..." />;
  }

  return <>{children}</>;
}
