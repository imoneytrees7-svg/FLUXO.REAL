import type { BookingBarber } from '@/lib/booking-types';

export type PublicShop = {
  id: string;
  name: string;
  slug: string;
  tagline: string;
  logoUrl: string | null;
  bannerUrl: string | null;
  primaryColor: string;
  address?: string;
};

export type PublicBookingData = {
  shop: PublicShop;
  professionals: import('@/lib/barber-types').Barber[];
  services: import('@/lib/services-data').Service[];
};

export function toBookingBarber(barber: PublicBookingData['professionals'][number]): BookingBarber {
  return {
    id: barber.id,
    name: barber.name,
    initials: barber.initials,
    specialty: barber.specialty,
    onlyFixedClients: barber.onlyFixedClients,
    photoUrl: barber.photoUrl,
  };
}
