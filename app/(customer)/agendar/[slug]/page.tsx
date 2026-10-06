'use client';

import { Suspense, useEffect, useState, useMemo } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { ClientBookingFlow } from '@/components/booking/client-booking-flow';
import {
  toBookingBarber,
  type PublicBookingData,
} from '@/lib/public-booking-data';
import type { Barber } from '@/lib/barber-types';
import type { BookingBarber } from '@/lib/booking-types';
import type { Service } from '@/lib/services-data';
import { Frown, Loader2 } from 'lucide-react';
import { getSessionUser, signOutUser } from '@/lib/auth-service';

type LoadState = {
  loading: boolean;
  shop: PublicBookingData['shop'] | null;
  professionals: Barber[];
  services: Service[];
  vipAccess?: boolean;
  vipProfessionalId?: string | null;
  notFound: boolean;
  unavailable: boolean;
};

function usePublicBookingData(slug: string, vipToken: string | null): LoadState {
  const [state, setState] = useState<LoadState>({
    loading: true,
    shop: null,
    professionals: [],
    services: [],
    notFound: false,
    unavailable: false,
  });

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const query = new URLSearchParams({ slug });
        if (vipToken) query.set('access_token', vipToken);
        const response = await fetch(`/api/booking/shop?${query}`, { cache: 'no-store' });
        if (cancelled) return;
        if (response.status === 404) {
          setState({ loading: false, shop: null, professionals: [], services: [], notFound: true, unavailable: false });
          return;
        }
        if (!response.ok) throw new Error('Public booking data request failed');
        const result = await response.json() as PublicBookingData;
        setState({ loading: false, ...result, notFound: false, unavailable: false });
      } catch {
        if (!cancelled) setState({ loading: false, shop: null, professionals: [], services: [], notFound: false, unavailable: true });
      }
    })();
    return () => { cancelled = true; };
  }, [slug, vipToken]);

  return state;
}

function BookingPageContent({ slug }: { slug: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [signedIn, setSignedIn] = useState(false);
  const vipToken = searchParams?.get('access_token') ?? null;
  const data = usePublicBookingData(slug, vipToken);
  const publicVipBarber = data.professionals.find((barber) => barber.id === data.vipProfessionalId);
  const isVipAccess = data.vipAccess === true;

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

  // The API returns only professionals allowed by the verified capability token.
  const visibleBarbers: BookingBarber[] = useMemo(
    () => data.professionals.map(toBookingBarber),
    [data.professionals],
  );
  const lockedBarbers: BookingBarber[] = [];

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
    if (data.unavailable) {
      return (
        <div className="flex min-h-screen flex-col items-center justify-center bg-chumbo-950 px-4 text-center">
          <h1 className="font-display text-2xl font-800 text-white">Agendamento temporariamente indisponível</h1>
          <p className="mt-2 max-w-sm text-sm text-zinc-500">Atualize a página em alguns instantes ou fale diretamente com a empresa.</p>
        </div>
      );
    }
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
      key={data.shop.id}
      publicShop={data.shop}
      publicShopId={data.shop.id}
      publicBarbers={data.professionals}
      shopName={data.shop.name}
      shopTagline={data.shop.tagline}
      isVipAccess={isVipAccess}
      vipAccessToken={isVipAccess ? vipToken ?? undefined : undefined}
      preselectedBarber={publicVipBarber ? toBookingBarber(publicVipBarber) : null}
      visibleBarbers={visibleBarbers}
      lockedBarbers={lockedBarbers}
      publicServices={data.services}
      onLogout={signedIn ? handleSignOut : undefined}
    />
  );
}

export default function CustomerBookingPage() {
  const { slug } = useParams<{ slug: string }>();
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
      <BookingPageContent key={slug} slug={slug} />
    </Suspense>
  );
}
