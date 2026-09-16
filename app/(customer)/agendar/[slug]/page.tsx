'use client';

import { Suspense, useEffect, useState } from 'react';
import { useBookingRouting } from '@/hooks/use-booking-routing';
import { ClientBookingFlow } from '@/components/booking/client-booking-flow';
import { getShopBySlug, isDemoShop } from '@/lib/link-service';
import { Frown } from 'lucide-react';

type ShopData = {
  name: string;
  tagline: string;
  found: boolean;
};

// Fallback used while the Supabase query is in flight, or when the slug
// doesn't match any shop. A local getShopBySlug is consulted first so the
// demo/default barbearia never breaks, then the database is queried.
function useShopData(slug: string): ShopData {
  const [data, setData] = useState<ShopData>(() => {
    const local = getShopBySlug(slug);
    return { name: local.name, tagline: local.tagline, found: true };
  });

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { supabase } = await import('@/lib/supabase');
        const { data: row, error } = await supabase
          .from('barbershops')
          .select('name, slug')
          .ilike('slug', slug)
          .maybeSingle();

        if (cancelled) return;

        if (error || !row) {
          // Database didn't find it. Check if it's in the local demo directory.
          const isDemo = isDemoShop(slug);
          if (isDemo) {
            const local = getShopBySlug(slug);
            setData({ name: local.name, tagline: local.tagline, found: true });
          } else {
            setData({ name: slug, tagline: '', found: false });
          }
          return;
        }

        setData({ name: row.name, tagline: '', found: true });
      } catch {
        if (!cancelled) {
          const local = getShopBySlug(slug);
          setData({ name: local.name, tagline: local.tagline, found: true });
        }
      }
    })();
    return () => { cancelled = true; };
  }, [slug]);

  return data;
}

function BookingPageContent({ slug }: { slug: string }) {
  const routing = useBookingRouting(slug);
  const shop = useShopData(slug);

  if (!shop.found) {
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
      shopName={shop.name}
      shopTagline={shop.tagline}
      isVipAccess={routing.isVipAccess}
      preselectedBarber={routing.preselectedBarber}
      visibleBarbers={routing.visibleBarbers}
      lockedBarbers={routing.lockedBarbers}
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
