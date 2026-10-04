import { supabase } from '@/lib/supabase';
import { USE_MOCK_DATA } from '@/lib/config';
import {
  defaultShopSettings,
  slugify,
  type ShopSettings,
} from '@/lib/settings-types';

const LOCAL_CACHE_KEY = 'shop-settings-v1';

type Listener = () => void;

let settings: ShopSettings = defaultShopSettings();
let started = false;
let realtimeChannel: ReturnType<typeof supabase.channel> | null = null;
let myShopId: string | null = null;
let sessionRevision = 0;
const listeners = new Set<Listener>();

function notify() {
  listeners.forEach((l) => l());
}

function normalizeHex(hex: string, fallback = defaultShopSettings().primaryColor): string {
  return isValidHexColor(hex) ? hex : fallback;
}

function normalizeInteger(value: number, fallback: number, min: number, max: number): number {
  return Number.isInteger(value) && value >= min && value <= max ? value : fallback;
}

function isValidHexColor(hex: string): boolean {
  return /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(hex);
}

function applySettings(next: ShopSettings): void {
  const defaults = defaultShopSettings();
  settings = {
    ...next,
    primaryColor: normalizeHex(next.primaryColor, defaults.primaryColor),
    backgroundColor: normalizeHex(next.backgroundColor, defaults.backgroundColor),
    cancellationWindowHours: normalizeInteger(next.cancellationWindowHours, defaults.cancellationWindowHours, 0, 24),
    cancellationFeePercent: normalizeInteger(next.cancellationFeePercent, defaults.cancellationFeePercent, 0, 100),
    depositEnabled: Boolean(next.depositEnabled),
    depositType: next.depositType === 'percent' ? 'percent' : 'fixed',
    depositValue: Number.isFinite(next.depositValue) && next.depositValue >= 0 ? Math.round(next.depositValue * 100) / 100 : defaults.depositValue,
  };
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

// Never reuse another account's settings from persistent browser storage.
function start(): void {
  if (started) return;
  started = true;
  if (typeof window !== 'undefined') {
    try { window.localStorage.removeItem(LOCAL_CACHE_KEY); } catch { /* storage unavailable */ }
  }
  if (!USE_MOCK_DATA) {
    supabase.auth.onAuthStateChange((event) => {
      if (event !== 'SIGNED_IN' && event !== 'SIGNED_OUT' && event !== 'USER_UPDATED') return;
      sessionRevision += 1;
      myShopId = null;
      if (realtimeChannel) void supabase.removeChannel(realtimeChannel);
      realtimeChannel = null;
      // Clear the previous tenant's theme immediately while the new session loads.
      applySettings(defaultShopSettings());
      if (event !== 'SIGNED_OUT') {
        // Defer Supabase work until after the auth callback to avoid locking auth.
        window.setTimeout(() => void loadFromDatabase(), 0);
      }
    });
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
  background_color: string | null;
  cancellation_window_hours: number | null;
  cancellation_fee_percent: number | null;
  deposit_enabled: boolean | null;
  deposit_type: string | null;
  deposit_value: number | null;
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
    backgroundColor: row.background_color || defaults.backgroundColor,
    cancellationWindowHours: row.cancellation_window_hours ?? defaults.cancellationWindowHours,
    cancellationFeePercent: row.cancellation_fee_percent ?? defaults.cancellationFeePercent,
    depositEnabled: row.deposit_enabled ?? defaults.depositEnabled,
    depositType: row.deposit_type === 'percent' ? 'percent' : 'fixed',
    depositValue: row.deposit_value ?? defaults.depositValue,
    address: row.address ?? defaults.address,
    mapUrl: row.address
      ? `https://maps.google.com/?q=${encodeURIComponent(row.address)}`
      : defaults.mapUrl,
    openingHours: hours,
  };
}

async function loadFromDatabase(): Promise<void> {
  if (USE_MOCK_DATA) return;
  const requestRevision = sessionRevision;

  try {
    const { data: rpc, error: rpcErr } = await supabase.rpc('get_my_barbershop');
    if (requestRevision !== sessionRevision) return;
    if (!rpcErr && rpc && rpc.length > 0) {
      const nextShopId = rpc[0].id as string;
      if (myShopId !== nextShopId && realtimeChannel) {
        void supabase.removeChannel(realtimeChannel);
        realtimeChannel = null;
      }
      myShopId = nextShopId;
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

  } catch {
    // Fail closed: never retain settings from an unverified shop.
  }
  if (requestRevision !== sessionRevision) return;
  myShopId = null;
  if (realtimeChannel) void supabase.removeChannel(realtimeChannel);
  realtimeChannel = null;
  applySettings(defaultShopSettings());
}

export async function saveShopSettings(
  values: Partial<ShopSettings>,
): Promise<ShopSettings> {
  const requestRevision = sessionRevision;
  const next: ShopSettings = {
    ...settings,
    ...values,
    slug: slugify(values.slug ?? settings.slug),
    primaryColor: normalizeHex(values.primaryColor ?? settings.primaryColor),
    backgroundColor: normalizeHex(values.backgroundColor ?? settings.backgroundColor, defaultShopSettings().backgroundColor),
    cancellationWindowHours: normalizeInteger(values.cancellationWindowHours ?? settings.cancellationWindowHours, settings.cancellationWindowHours, 0, 24),
    cancellationFeePercent: normalizeInteger(values.cancellationFeePercent ?? settings.cancellationFeePercent, settings.cancellationFeePercent, 0, 100),
    depositEnabled: values.depositEnabled ?? settings.depositEnabled,
    depositType: (values.depositType ?? settings.depositType) === 'percent' ? 'percent' : 'fixed',
    depositValue: Number.isFinite(values.depositValue ?? settings.depositValue) && (values.depositValue ?? settings.depositValue) >= 0
      ? Math.round((values.depositValue ?? settings.depositValue) * 100) / 100
      : settings.depositValue,
  };

  if (!/^[a-z0-9][a-z0-9-]{1,48}[a-z0-9]$/.test(next.slug)) {
    throw new Error('O endereço deve ter de 3 a 50 caracteres: letras, números e hífens.');
  }

  if (!USE_MOCK_DATA) {
    const { data: rpc, error: rpcError } = await supabase.rpc('get_my_barbershop');
    if (rpcError) throw rpcError;
    if (requestRevision !== sessionRevision) {
      throw new Error('A empresa da sessão mudou. Confira os dados antes de salvar novamente.');
    }
    const shopId = rpc?.[0]?.id as string | undefined;
    if (shopId !== myShopId) {
      await loadFromDatabase();
      throw new Error('A empresa da sessão mudou. Confira os dados antes de salvar novamente.');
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
          slug: next.slug,
          logo_url: next.logoUrl,
          banner_url: next.bannerUrl,
          primary_color: next.primaryColor,
          background_color: next.backgroundColor,
          cancellation_window_hours: next.cancellationWindowHours,
          cancellation_fee_percent: next.cancellationFeePercent,
          deposit_enabled: next.depositEnabled,
          deposit_type: next.depositType,
          deposit_value: next.depositValue,
          phone: next.phone,
          whatsapp: next.whatsapp,
          whatsapp_message_template: next.whatsappMessageTemplate,
          instagram: next.instagram,
          address: next.address,
          opening_hours: hours,
        })
        .eq('id', shopId)
        .select('id, slug')
        .single();
      if (error?.code === '23505') throw new Error('Este endereço já pertence a outra empresa. Escolha outro.');
      if (error) throw error;
      if (!updated || updated.slug !== next.slug) throw new Error('Não foi possível confirmar a gravação do endereço.');
    }
    if (requestRevision !== sessionRevision || shopId !== myShopId) {
      throw new Error('A empresa da sessão mudou. Confira os dados antes de salvar novamente.');
    }
  }

  applySettings(next);
  return next;
}
