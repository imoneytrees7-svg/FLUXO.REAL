export type WhatsAppStatus = 'not_requested' | 'unavailable' | 'accepted' | 'failed';

type ConfirmationDetails = {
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

// The approved utility template has six body variables and one dynamic URL
// button. Its URL prefix is https://fluxoreal.net.br/cancelar/.
export async function sendBookingWhatsApp(details: ConfirmationDetails): Promise<WhatsAppStatus> {
  const token = process.env.WHATSAPP_ACCESS_TOKEN;
  const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  const template = process.env.WHATSAPP_BOOKING_TEMPLATE;
  const version = process.env.WHATSAPP_GRAPH_API_VERSION;
  if (!token || !phoneId || !template || !version || !details.cancellationToken ||
      !/^\d+$/.test(phoneId) || !/^v\d+\.\d+$/.test(version)) return 'unavailable';

  const date = details.dateIso.split('-').reverse().join('/');
  const values = [
    details.clientName, details.shopName, details.serviceTitle,
    `${date} às ${details.time}`, details.professionalName,
    details.address || 'Consulte a barbearia',
  ];
  try {
    const response = await fetch(`https://graph.facebook.com/${version}/${phoneId}/messages`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        to: `55${details.phone}`,
        type: 'template',
        template: {
          name: template,
          language: { code: 'pt_BR' },
          components: [
            { type: 'body', parameters: values.map((text) => ({ type: 'text', text })) },
            { type: 'button', sub_type: 'url', index: '0', parameters: [{ type: 'text', text: details.cancellationToken }] },
          ],
        },
      }),
      signal: AbortSignal.timeout(6000),
      cache: 'no-store',
    });
    if (!response.ok) {
      console.error('[booking] WhatsApp rejeitou confirmação:', response.status);
      return 'failed';
    }
    const payload = await response.json() as { messages?: Array<{ id?: string }> };
    return payload.messages?.[0]?.id ? 'accepted' : 'failed';
  } catch (error) {
    console.error('[booking] Falha ao chamar WhatsApp:', error instanceof Error ? error.name : 'unknown');
    return 'failed';
  }
}
