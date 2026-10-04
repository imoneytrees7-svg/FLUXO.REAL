import { USE_MOCK_DATA } from './config';
import type { WeekDayIndex } from '@/lib/barber-types';

export type DayHours = {
  open: boolean;
  start: string;
  end: string;
};

export type ShopSettings = {
  name: string;
  tagline: string;
  slug: string;
  phone: string;
  whatsapp: string;
  whatsappMessageTemplate: string;
  instagram: string;
  logoUrl: string | null;
  bannerUrl: string | null;
  primaryColor: string;
  backgroundColor: string;
  cancellationWindowHours: number;
  cancellationFeePercent: number;
  depositEnabled: boolean;
  depositType: 'fixed' | 'percent';
  depositValue: number;
  address: string;
  mapUrl: string;
  openingHours: Record<WeekDayIndex, DayHours>;
};

export type SettingsFormValues = Omit<ShopSettings, 'openingHours'> & {
  openingHours: Record<WeekDayIndex, DayHours>;
};

export function defaultOpeningHours(): Record<WeekDayIndex, DayHours> {
  const closed: DayHours = { open: false, start: '09:00', end: '20:00' };
  const openDay: DayHours = { open: true, start: '09:00', end: '20:00' };
  return {
    0: closed,
    1: openDay,
    2: openDay,
    3: openDay,
    4: openDay,
    5: openDay,
    6: openDay,
  };
}

export function defaultShopSettings(): ShopSettings {
  return {
    name: USE_MOCK_DATA ? 'Barbearia Navalha' : '',
    tagline: USE_MOCK_DATA ? 'Estilo e precisão em cada corte' : '',
    slug: USE_MOCK_DATA ? 'barbearia-navalha' : '',
    phone: USE_MOCK_DATA ? '(11) 3456-7890' : '',
    whatsapp: '',
    whatsappMessageTemplate: 'Olá {cliente}! Seu agendamento na {barbearia} está confirmado: {servico}, dia {data} às {hora}, com {profissional}. Endereço: {endereco}. Para cancelar, avise a barbearia com pelo menos 3 horas de antecedência pelo WhatsApp {contato}.',
    instagram: USE_MOCK_DATA ? 'https://instagram.com/barbearianavalha' : '',
    logoUrl: null,
    bannerUrl: null,
    primaryColor: '#D97706',
    backgroundColor: '#1C1917',
    cancellationWindowHours: 3,
    cancellationFeePercent: 50,
    depositEnabled: false,
    depositType: 'fixed',
    depositValue: 0,
    address: USE_MOCK_DATA ? 'R. Augusta, 1200 - São Paulo, SP' : '',
    mapUrl: USE_MOCK_DATA ? 'https://maps.google.com/?q=R.+Augusta,+1200+-+São+Paulo,+SP' : '',
    openingHours: defaultOpeningHours(),
  };
}

export function slugify(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}
