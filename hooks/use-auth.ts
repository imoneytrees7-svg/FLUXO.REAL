'use client';

import { useState, useCallback, useEffect, useMemo } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import type { User, UserRole } from '@/lib/auth-types';
import {
  getSessionUser,
  onAuthChange,
  loginWithEmail,
  signUpWithEmail,
  signOutUser,
} from '@/lib/auth-service';
import { isOwner, isBackofficeRole } from '@/lib/auth-types';

export type SignUpResult = {
  user: User;
  pending: boolean;
  needsShop: boolean;
};

export function useAuth() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    void getSessionUser().then((u) => {
      setUser(u);
      setLoading(false);
    });
    let cleanup: (() => void) | null = null;
    void onAuthChange((u) => setUser(u)).then((unsub) => {
      cleanup = unsub;
    });
    return () => {
      cleanup?.();
    };
  }, []);

  const signIn = useCallback(
    async (email: string, password: string): Promise<User> => {
      const u = await loginWithEmail(email, password);
      setUser(u);
      return u;
    },
    [],
  );

  const signUp = useCallback(
    async (email: string, password: string, name: string, role: UserRole = 'client'): Promise<SignUpResult> => {
      const { user: u, pending } = await signUpWithEmail(email, password, name, role);
      setUser(u);
      return {
        user: u,
        pending,
        needsShop: role === 'owner' && !pending,
      };
    },
    [],
  );

  const signOut = useCallback(async () => {
    await signOutUser();
    setUser(null);
  }, []);

  const requireRole = useCallback(
    (allowed: UserRole | UserRole[]) => {
      if (loading) return;
      const roles = Array.isArray(allowed) ? allowed : [allowed];
      if (!user || !roles.includes(user.role)) {
        if (typeof window !== 'undefined' && window.location.pathname !== '/login') {
          window.location.replace('/login');
        }
      }
    },
    [user, loading],
  );

  return useMemo(
    () => ({
      user,
      loading,
      isAuthenticated: !!user,
      isAdmin: user ? isBackofficeRole(user.role) && user.status !== 'pending' : false,
      isOwner: user ? isOwner(user.role) && user.status === 'active' : false,
      isClient: user?.role === 'client',
      isPendingOwnerOrStaff:
        !!user && user.status === 'pending' && user.role !== 'client',
      signIn,
      signUp,
      signOut,
      requireRole,
    }),
    [user, loading, signIn, signUp, signOut, requireRole],
  );
}
