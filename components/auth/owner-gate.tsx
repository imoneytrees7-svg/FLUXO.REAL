'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { getSessionUser } from '@/lib/auth-service';
import { isOwner } from '@/lib/auth-types';
import { FullScreenLoader } from '@/components/auth/full-screen-loader';
import type { User } from '@/lib/auth-types';

// Wraps owner-only pages. Staff gets redirected to the financeiro view,
// which is the only backoffice page scoped to their own commissions.
export function OwnerGate({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void getSessionUser().then((u) => {
      console.log('[gate] OwnerGate — perfil recebido:', u ? { role: u.role, status: u.status } : null);
      if (cancelled) return;
      setUser(u);
      setReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!ready) return;
    const activeOwner = user && isOwner(user.role) && user.status === 'active';
    if (!activeOwner) {
      router.replace(
        user && user.status !== 'pending' ? '/login' : '/aguardando-aprovacao',
      );
    }
  }, [ready, user, router]);

  if (!ready) return <FullScreenLoader />;

  const activeOwner = user && isOwner(user.role) && user.status === 'active';
  if (!activeOwner) {
    return <FullScreenLoader label="Redirecionando..." />;
  }

  return <>{children}</>;
}
