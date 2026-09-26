'use client';

import { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { getSessionUser } from '@/lib/auth-service';
import type { BillingState } from '@/lib/billing-plans';

export function BillingGate({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [blocked, setBlocked] = useState(false);

  useEffect(() => {
    let active = true;
    if (pathname === '/plano' || pathname === '/unidades') { setLoading(false); setBlocked(false); return; }
    void (async () => {
      const user = await getSessionUser();
      if (!active) return;
      if (user?.role !== 'owner' || !user.barbershopId) { setLoading(false); return; }
      try {
        const response = await fetch('/api/billing/status', { cache: 'no-store' });
        // Fail closed for paid routes if billing is live and the status cannot
        // be verified; /plano remains accessible for recovery.
        const state = response.ok ? await response.json() as BillingState : null;
        const noAccess = Boolean(state?.configured && state.required && !state.plan);
        const wrongUnit = Boolean(state?.isSecondary && state.plan !== 'empire');
        const premiumOnly = Boolean(pathname === '/marketing' && state?.required && state?.plan === 'starter');
        const denied = !state || noAccess || wrongUnit || premiumOnly;
        if (active) {
          setBlocked(denied);
          setLoading(false);
          if (denied) router.replace(wrongUnit ? '/unidades' : '/plano');
        }
      } catch {
        if (active) { setBlocked(true); setLoading(false); router.replace('/plano'); }
      }
    })();
    return () => { active = false; };
  }, [pathname, router]);

  if (loading || blocked) return <div className="p-8 text-center text-zinc-400">Verificando assinatura...</div>;
  return <>{children}</>;
}
