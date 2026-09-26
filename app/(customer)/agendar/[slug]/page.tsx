'use client';

import { Suspense, useEffect, useState, useMemo } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useBookingRouting } from '@/hooks/use-booking-routing';
import { ClientBookingFlow } from '@/components/booking/client-booking-flow';
import { getShopBySlug, isDemoShop } from '@/lib/link-service';
import {
  fetchShopBySlug,
  fetchPublicProfessionals,
  fetchPublicServices,
  toBookingBarber,
  type PublicShop,
} from '@/lib/public-booking-data';
import type { Barber } from '@/lib/barber-types';
import type { BookingBarber } from '@/lib/booking-types';
import type { Service } from '@/lib/services-data';
import { Frown, Loader2 } from 'lucide-react';
import { getSessionUser, signOutUser } from '@/lib/auth-service';

type LoadState = {
  loading: boolean;
  shop: PublicShop | null;
  professionals: Barber[];
  services: Service[];
  notFound: boolean;
};

function usePublicBookingData(slug: string): LoadState {
  const [state, setState] = useState<LoadState>({
    loading: true,
    shop: null,
    professionals: [],
    services: [],
    notFound: false,
  });

  useEffect(() => {
    let cancelled = false;
    (async () => {
      // Try the database first (production shops).
      const shop = await fetchShopBySlug(slug);
      if (cancelled) return;

      if (!shop) {
        // Fall back to the local demo directory.
        if (isDemoShop(slug)) {
          const local = getShopBySlug(slug);
          setState({
            loading: false,
            shop: {
              id: 'demo',
              name: local.name,
              slug,
              tagline: local.tagline,
              logoUrl: null,
              bannerUrl: null,
              primaryColor: '#b8873b',
            },
            professionals: [],
            services: [],
            notFound: false,
          });
        } else {
          setState({
            loading: false,
            shop: null,
            professionals: [],
            services: [],
            notFound: true,
          });
        }
        return;
      }

      const [professionals, services] = await Promise.all([
        fetchPublicProfessionals(shop.id),
        fetchPublicServices(shop.id),
      ]);
      if (cancelled) return;

      setState({
        loading: false,
        shop,
        professionals,
        services,
        notFound: false,
      });
    })();
    return () => { cancelled = true; };
  }, [slug]);

  return state;
}

function BookingPageContent({ slug }: { slug: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [signedIn, setSignedIn] = useState(false);
  const routing = useBookingRouting(slug);
  const data = usePublicBookingData(slug);
  const vipId = searchParams?.get('vip');
  const publicVipBarber = data.professionals.find((barber) => barber.id === vipId);
  const isVipAccess = Boolean(publicVipBarber) || routing.isVipAccess || searchParams?.get('access') === 'vip';

  useEffect(() => {
    let active = true;
    void getSessionUser().then((user) => {
      if (active) setSignedIn(Boolean(user));
    });
    return () => { active = false; };
  }, []);

  const handleSignOut = async () => {
    await signOutUser();
    router.replace('/login');
    router.refresh();
  };

  // Merge database professionals into the booking routing results.
  // The routing hook reads from the admin barber-service store (which is
  // auth-gated), so on the public page it may come back empty. We augment it
  // with the professionals fetched directly from the database.
  const visibleBarbers: BookingBarber[] = useMemo(() => {
    if (data.shop?.id === 'demo') {
      return routing.visibleBarbers;
    }
    const fromDb = data.professionals.map(toBookingBarber);
    if (isVipAccess) {
      // VIP sees everyone, including locked professionals.
      return fromDb;
    }
    // Universal link: only show professionals whose agenda is NOT locked
    // (onlyFixedClients = false).
    return fromDb.filter((b) => !b.onlyFixedClients);
  }, [data.professionals, data.shop?.id, routing.visibleBarbers, isVipAccess]);

  const lockedBarbers: BookingBarber[] = useMemo(() => {
    if (data.shop?.id === 'demo') {
      return routing.lockedBarbers;
    }
    const fromDb = data.professionals.map(toBookingBarber);
    if (isVipAccess) return [];
    return fromDb.filter((b) => b.onlyFixedClients);
  }, [data.professionals, data.shop?.id, routing.lockedBarbers, isVipAccess]);

  if (data.loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-chumbo-950">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="h-8 w-8 animate-spin text-couro-500" strokeWidth={1.75} />
          <p className="text-sm text-zinc-500">Carregando agendamento...</p>
        </div>
      </div>
    );
  }

  if (data.notFound || !data.shop) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-chumbo-950 px-4 text-center">
        <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-chumbo-800">
          <Frown className="h-7 w-7 text-zinc-500" strokeWidth={1.75} />
        </div>
        <h1 className="font-display text-2xl font-800 text-white">
          Barbearia não encontrada
        </h1>
        <p className="mt-2 max-w-sm text-sm text-zinc-500">
          O link que você acessou não corresponde a nenhuma barbearia
          cadastrada. Confira o endereço com o seu barbeiro e tente novamente.
        </p>
      </div>
    );
  }

  return (
    <ClientBookingFlow
      publicShopId={data.shop.id === 'demo' ? undefined : data.shop.id}
      publicBarbers={data.professionals}
      shopName={data.shop.name}
      shopTagline={data.shop.tagline}
      isVipAccess={isVipAccess}
      preselectedBarber={publicVipBarber ? toBookingBarber(publicVipBarber) : routing.preselectedBarber}
      visibleBarbers={visibleBarbers}
      lockedBarbers={lockedBarbers}
      publicServices={data.shop.id === 'demo' ? undefined : data.services}
      onLogout={signedIn ? handleSignOut : undefined}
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
            <Loader2 className="h-8 w-8 animate-spin text-couro-500" strokeWidth={1.75} />
            <p className="text-sm text-zinc-500">Carregando agendamento...</p>
          </div>
        </div>
      }
    >
      <BookingPageContent slug={params.slug} />
    </Suspense>
  );
}
