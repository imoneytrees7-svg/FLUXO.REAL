'use client';

import { Suspense, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useBookingRouting } from '@/hooks/use-booking-routing';
import { ClientBookingFlow } from '@/components/booking/client-booking-flow';
import { getSessionUser, signOutUser } from '@/lib/auth-service';
import { getShopBySlug } from '@/lib/link-service';

function BookingPageContent({ slug }: { slug: string }) {
  const router = useRouter();
  const routing = useBookingRouting(slug);
  const [authState, setAuthState] = useState<'checking' | 'allowed'>('checking');

  useEffect(() => {
    void getSessionUser().then((user) => {
      if (!user) {
        router.replace('/login');
        return;
      }
      setAuthState('allowed');
    });
  }, [router]);

  if (authState === 'checking') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-chumbo-950">
        <div className="flex flex-col items-center gap-3">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-chumbo-700 border-t-couro-500" />
          <p className="text-sm text-zinc-500">Verificando acesso...</p>
        </div>
      </div>
    );
  }

  // Unknown slugs fall back to the demo shop so VIP links never hit a dead end
  const shop = getShopBySlug(slug);

  return (
    <ClientBookingFlow
      shopName={shop.name}
      shopTagline={shop.tagline}
      isVipAccess={routing.isVipAccess}
      preselectedBarber={routing.preselectedBarber}
      visibleBarbers={routing.visibleBarbers}
      lockedBarbers={routing.lockedBarbers}
      onLogout={() => {
        void signOutUser();
        router.push('/login');
        router.refresh();
      }}
    />
  );
}

export default function CustomerBookingPage({
  params,
}: {
  params: { slug: string };
}) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-chumbo-950">
          <div className="flex flex-col items-center gap-3">
            <div className="h-8 w-8 animate-spin rounded-full border-2 border-chumbo-700 border-t-couro-500" />
            <p className="text-sm text-zinc-500">Carregando agendamento...</p>
          </div>
        </div>
      }
    >
      <BookingPageContent slug={params.slug} />
    </Suspense>
  );
}
