import type { AdminAppointment } from '@/lib/booking-store';
import { normalizePhoneDigits } from '@/lib/client-service';
import type { ShopSettings } from '@/lib/settings-types';

export const WHATSAPP_MESSAGE_FIELDS = [
  '{cliente}', '{barbearia}', '{servico}', '{data}', '{hora}',
  '{profissional}', '{endereco}', '{contato}',
] as const;

export function whatsappRecipient(phone: string): string | null {
  const digits = normalizePhoneDigits(phone);
  // Brazilian country code + DDD + a landline or mobile number.
  return /^55[1-9]\d{9,10}$/.test(digits) ? digits : null;
}

export function bookingWhatsAppMessage(
  template: string,
  appointment: Pick<AdminAppointment, 'client' | 'service' | 'dateIso' | 'time' | 'professional'>,
  shop: Pick<ShopSettings, 'name' | 'address' | 'phone' | 'whatsapp'>,
): string {
  const date = new Date(`${appointment.dateIso}T12:00:00Z`);
  const fields: Record<string, string> = {
    cliente: appointment.client,
    barbearia: shop.name,
    servico: appointment.service,
    data: Number.isNaN(date.getTime()) ? appointment.dateIso : date.toLocaleDateString('pt-BR', { timeZone: 'UTC' }),
    hora: appointment.time,
    profissional: appointment.professional,
    endereco: shop.address || 'Consulte a barbearia',
    contato: shop.whatsapp || shop.phone || 'a barbearia',
  };

  return template.replace(/\{(cliente|barbearia|servico|data|hora|profissional|endereco|contato)\}/g, (_, key: string) => fields[key]);
}

export function bookingWhatsAppUrl(appointment: AdminAppointment, shop: ShopSettings): string | null {
  const recipient = whatsappRecipient(appointment.phone);
  if (!recipient || !shop.whatsapp.trim() || !shop.whatsappMessageTemplate.trim()) return null;
  const message = bookingWhatsAppMessage(shop.whatsappMessageTemplate, appointment, shop);
  return `https://web.whatsapp.com/send?phone=${recipient}&text=${encodeURIComponent(message)}`;
}
