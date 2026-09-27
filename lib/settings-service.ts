import { supabase } from '@/lib/supabase';
import { USE_MOCK_DATA } from '@/lib/config';
import {
  defaultShopSettings,
  type ShopSettings,
} from '@/lib/settings-types';

const LOCAL_CACHE_KEY = 'shop-settings-v1';

type Listener = () => void;

let settings: ShopSettings = defaultShopSettings();
let started = false;
let realtimeChannel: ReturnType<typeof supabase.channel> | null = null;
let myShopId: string | null = null;
const listeners = new Set<Listener>();

function notify() {
  listeners.forEach((l) => l());
}

function readLocalCache(): ShopSettings | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(LOCAL_CACHE_KEY);
    return raw ? (JSON.parse(raw) as ShopSettings) : null;
  } catch {
    return null;
  }
}

function writeLocalCache(next: ShopSettings): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LOCAL_CACHE_KEY, JSON.stringify(next));
  } catch {
    // quota or private mode — cache is best-effort only
  }
}

function normalizeHex(hex: string): string {
  return isValidHexColor(hex) ? hex : defaultShopSettings().primaryColor;
}

function isValidHexColor(hex: string): boolean {
  return /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(hex);
}

function applySettings(next: ShopSettings): void {
  settings = { ...next, primaryColor: normalizeHex(next.primaryColor) };
  writeLocalCache(settings);
  notify();
}

export function getShopSettings(): ShopSettings {
  return settings;
}

export function subscribeShopSettings(listener: Listener): () => void {
  listeners.add(listener);
  start();
  return () => {
    listeners.delete(listener);
  };
}

// Loads local cache first (instant), then the database (source of truth).
function start(): void {
  if (started) return;
  started = true;

  const cached = readLocalCache();
  if (cached) {
    settings = { ...defaultShopSettings(), ...cached, primaryColor: normalizeHex(cached.primaryColor) };
  }

  void loadFromDatabase();
}

type ShopRow = {
  id: string;
  slug: string;
  name: string;
  logo_url: string | null;
  banner_url: string | null;
  primary_color: string;
  phone: string | null;
  whatsapp: string | null;
  whatsapp_message_template: string | null;
  instagram: string | null;
  address: string | null;
  city: string | null;
  opening_hours: Record<string, { open?: boolean; start?: string; end?: string }> | null;
};

function mapShopRow(row: ShopRow): ShopSettings {
  const defaults = defaultShopSettings();
  const hours = { ...defaults.openingHours };
  if (row.opening_hours) {
    for (const key of Object.keys(row.opening_hours)) {
      const idx = Number(key);
      if (idx >= 0 && idx <= 6) {
        const h = row.opening_hours[key];
        hours[idx as keyof typeof hours] = {
          open: h?.open ?? defaults.openingHours[idx as keyof typeof hours].open,
          start: h?.start ?? '09:00',
          end: h?.end ?? '20:00',
        };
      }
    }
  }
  return {
    name: row.name || defaults.name,
    tagline: defaults.tagline,
    slug: row.slug,
    phone: row.phone ?? defaults.phone,
    whatsapp: row.whatsapp ?? '',
    whatsappMessageTemplate: row.whatsapp_message_template ?? defaults.whatsappMessageTemplate,
    instagram: row.instagram ?? defaults.instagram,
    logoUrl: row.logo_url,
    bannerUrl: row.banner_url,
    primaryColor: row.primary_color || defaults.primaryColor,
    address: row.address ?? defaults.address,
    mapUrl: row.address
      ? `https://maps.google.com/?q=${encodeURIComponent(row.address)}`
      : defaults.mapUrl,
    openingHours: hours,
  };
}

async function loadFromDatabase(): Promise<void> {
  if (USE_MOCK_DATA) return;

  try {
    const { data: rpc, error: rpcErr } = await supabase.rpc('get_my_barbershop');
    if (!rpcErr && rpc && rpc.length > 0) {
      myShopId = rpc[0].id as string;
      applySettings({ ...defaultShopSettings(), ...mapShopRow(rpc[0] as unknown as ShopRow) });

      if (!realtimeChannel) {
        realtimeChannel = supabase
          .channel('barbershop-sync')
          .on(
            'postgres_changes',
            { event: 'UPDATE', schema: 'public', table: 'barbershops', filter: `id=eq.${myShopId}` },
            () => void loadFromDatabase(),
          )
          .subscribe();
      }
      return;
    }

    // No barbershop linked to this user — keep defaults.
    // Never fall back to an arbitrary shop (multi-tenant isolation).
  } catch {
    // database unreachable — cache/defaults remain in use
  }
}

export async function saveShopSettings(
  values: Partial<ShopSettings>,
): Promise<ShopSettings> {
  const next: ShopSettings = { ...settings, ...values, primaryColor: normalizeHex(values.primaryColor ?? settings.primaryColor) };

  if (!USE_MOCK_DATA) {
    let shopId = myShopId;
    if (!shopId) {
      const { data: rpc, error: rpcError } = await supabase.rpc('get_my_barbershop');
      if (rpcError) throw rpcError;
      shopId = rpc && rpc.length > 0 ? (rpc[0].id as string) : null;
      if (shopId) myShopId = shopId;
    }

    if (!shopId) throw new Error('Nenhuma barbearia vinculada a esta conta.');

    if (shopId) {
      const hours: Record<string, { open: boolean; start: string; end: string }> = {};
      for (const [k, v] of Object.entries(next.openingHours)) {
        hours[k] = { open: v.open, start: v.start, end: v.end };
      }
      const { data: updated, error } = await supabase
        .from('barbershops')
        .update({
          name: next.name,
          logo_url: next.logoUrl,
          banner_url: next.bannerUrl,
          primary_color: next.primaryColor,
          phone: next.phone,
          whatsapp: next.whatsapp,
          whatsapp_message_template: next.whatsappMessageTemplate,
          instagram: next.instagram,
          address: next.address,
          opening_hours: hours,
        })
        .eq('id', shopId)
        .select('id')
        .single();
      if (error) throw error;
      if (!updated) throw new Error('Não foi possível confirmar a gravação das configurações.');
    }
  }

  applySettings(next);
  return next;
}
