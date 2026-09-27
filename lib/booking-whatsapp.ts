import 'server-only';
import { calendarDatabase } from '@/lib/calendar-server';
import { bookingSender, metaRequest, WHATSAPP_TEMPLATE, WHATSAPP_TEMPLATE_LANGUAGE } from '@/lib/whatsapp-server';

export type WhatsAppStatus = 'not_requested' | 'unavailable' | 'accepted' | 'failed';

type ConfirmationDetails = {
  bookingId: string;
  shopId: string;
  phone: string;
  clientName: string;
  shopName: string;
  serviceTitle: string;
  dateIso: string;
  time: string;
  professionalName: string;
  address: string;
  cancellationToken: string | null;
};

export async function sendBookingWhatsApp(details: ConfirmationDetails): Promise<WhatsAppStatus> {
  if (!details.cancellationToken) return 'unavailable';
  const digits = details.phone.replace(/\D/g, '');
  const to = digits.startsWith('55') && digits.length >= 12 ? digits : `55${digits}`;
  if (!/^55[1-9]\d{9,10}$/.test(to)) return 'unavailable';

  try {
    const sender = await bookingSender(details.shopId);
    if (!sender) return 'unavailable';
    const date = details.dateIso.split('-').reverse().join('/');
    const values = [
      details.clientName, details.shopName, details.serviceTitle,
      `${date} às ${details.time}`, details.professionalName,
      details.address || 'Consulte a barbearia',
    ];
    const payload = await metaRequest<{ messages?: Array<{ id?: string }> }>(`${sender.phoneId}/messages`, sender.token, {
      method: 'POST',
      body: {
        messaging_product: 'whatsapp', to, type: 'template',
        template: {
          name: WHATSAPP_TEMPLATE, language: { code: WHATSAPP_TEMPLATE_LANGUAGE },
          components: [
            { type: 'body', parameters: values.map((text) => ({ type: 'text', text })) },
            { type: 'button', sub_type: 'url', index: '0', parameters: [{ type: 'text', text: details.cancellationToken }] },
          ],
        },
      },
    });
    const messageId = payload.messages?.[0]?.id;
    if (!messageId) return 'failed';
    const db = calendarDatabase();
    const { error } = await db.from('whatsapp_message_deliveries').upsert({
      meta_message_id: messageId, booking_id: details.bookingId,
      barbershop_id: details.shopId, status: 'accepted', updated_at: new Date().toISOString(),
    }, { onConflict: 'meta_message_id', ignoreDuplicates: true });
    const { error: attachError } = await db.from('whatsapp_message_deliveries')
      .update({ booking_id: details.bookingId })
      .eq('meta_message_id', messageId).eq('barbershop_id', details.shopId);
    if (error || attachError) console.error('[booking] WhatsApp delivery tracking unavailable:', error?.code ?? attachError?.code);
    return 'accepted';
  } catch (error) {
    console.error('[booking] WhatsApp confirmation failed:', error instanceof Error ? error.message : 'unknown');
    return 'failed';
  }
}
