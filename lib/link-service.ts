import type {
  LinkAccessType,
  ParsedBookingParams,
  BookingLink,
  WhatsAppShareData,
} from '@/lib/link-types';
import { bookingBarbers, DEFAULT_WHATSAPP_MESSAGE } from '@/lib/booking-data';
import { getBarbers, syncBookingBarbers } from '@/lib/barber-service';
import { getShopSettings } from '@/lib/settings-service';

// Links must point to the production domain the customer's browser sees,
// not a hardcoded placeholder. On the client we use window.location.origin;
// on the server (SSR/preview) we fall back to the known production URL.
export const PRODUCTION_BASE_URL = 'https://fluxoreal.net.br';

function resolveBaseUrl(): string {
  if (typeof window !== 'undefined') return window.location.origin;
  return PRODUCTION_BASE_URL;
}

export const DEFAULT_SHOP_SLUG = 'barbearia-navalha';

export type ShopInfo = { name: string; tagline: string };

// Check if a slug is in the local demo directory (not a settings fallback).
export function isDemoShop(slug: string): boolean {
  return Boolean(SHOP_DIRECTORY[slug.toLowerCase()]);
}

export function getShopBySlug(slug: string): ShopInfo {
  const settings = getShopSettings();
  if (slug === settings.slug) {
    return { name: settings.name, tagline: settings.tagline };
  }
  const demo = SHOP_DIRECTORY[slug];
  if (demo) return demo;
  return { name: settings.name, tagline: settings.tagline };
}

const SHOP_DIRECTORY: Record<string, ShopInfo> = {
  [DEFAULT_SHOP_SLUG]: {
    name: 'Barbearia Navalha',
    tagline: 'Estilo e precisão em cada corte',
  },
};

export function buildVipPath(slug: string, professionalId: string): string {
  return `/agendar/${slug}?vip=${professionalId}`;
}

export function buildVipShopPath(slug: string): string {
  return `/agendar/${slug}?access=vip`;
}

export function buildPublicPath(slug: string): string {
  return `/agendar/${slug}`;
}

function barberExists(id: string): boolean {
  syncBookingBarbers();
  return bookingBarbers.some((b) => b.id === id) || getBarbers().some((b) => b.id === id);
}

export function parseBookingParams(
  searchParams: URLSearchParams,
  slug: string,
): ParsedBookingParams {
  const vipRaw = searchParams.get('vip');
  const accessRaw = searchParams.get('access');

  if (vipRaw && barberExists(vipRaw)) {
    return { accessType: 'vip', professionalId: vipRaw, slug };
  }

  const accessType: LinkAccessType = accessRaw === 'vip' ? 'vip' : 'public';
  const profRaw = searchParams.get('prof');
  const professionalId =
    profRaw && barberExists(profRaw)
      ? profRaw
      : null;

  if (accessType === 'vip' && professionalId) {
    return { accessType: 'vip', professionalId, slug };
  }

  return { accessType: 'public', professionalId: null, slug };
}

export function buildVipLink(slug: string, professionalId: string): string {
  return `${resolveBaseUrl()}${buildVipPath(slug, professionalId)}`;
}

export function buildVipShopLink(slug: string): string {
  return `${resolveBaseUrl()}${buildVipShopPath(slug)}`;
}

export function buildPublicLink(slug: string): string {
  return `${resolveBaseUrl()}${buildPublicPath(slug)}`;
}

export function buildWhatsAppMessage(
  link: string,
  customMessage?: string,
): WhatsAppShareData {
  const message = customMessage?.trim() || DEFAULT_WHATSAPP_MESSAGE;
  const encoded = encodeURIComponent(`${message}\n\n${link}`);
  return {
    url: link,
    message,
    deepLink: `https://wa.me/?text=${encoded}`,
  };
}

export function generateAllLinks(slug: string): BookingLink[] {
  const publicLink: BookingLink = {
    id: 'public',
    slug,
    professionalId: null,
    professionalName: 'Barbearia',
    accessType: 'public',
    url: buildPublicLink(slug),
    label: 'Link Público',
    locked: false,
  };

  const vipLinks: BookingLink[] = bookingBarbers.map((barber) => ({
    id: `vip-${barber.id}`,
    slug,
    professionalId: barber.id,
    professionalName: barber.name,
    accessType: 'vip',
    url: buildVipLink(slug, barber.id),
    label: `Link VIP — ${barber.name}`,
    locked: barber.onlyFixedClients,
  }));

  return [publicLink, ...vipLinks];
}
