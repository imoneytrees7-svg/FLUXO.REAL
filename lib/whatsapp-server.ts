import 'server-only';
import { createCipheriv, createDecipheriv, createHmac, randomBytes } from 'node:crypto';
import { calendarDatabase } from '@/lib/calendar-server';

export const WHATSAPP_TEMPLATE = 'fluxo_real_agendamento_confirmado';
export const WHATSAPP_TEMPLATE_LANGUAGE = 'pt_BR';

type Connection = {
  barbershop_id: string;
  waba_id: string;
  phone_number_id: string;
  display_phone_number: string;
  access_token_ciphertext: string;
  token_expires_at: string | null;
  template_status: string;
  registration_status: string;
};

function metaConfig() {
  const appId = process.env.META_APP_ID;
  const appSecret = process.env.META_APP_SECRET;
  const version = process.env.META_GRAPH_API_VERSION;
  if (!appId || !appSecret || !version || !/^\d+$/.test(appId) || !/^v\d+\.\d+$/.test(version)) {
    throw new Error('WhatsApp Business Platform não configurado.');
  }
  return { appId, appSecret, version };
}

export function metaSignupConfig() {
  const { appId, version } = metaConfig();
  const configId = process.env.META_EMBEDDED_SIGNUP_CONFIG_ID;
  if (!configId || !/^\d+$/.test(configId)) throw new Error('Cadastro da Meta não configurado.');
  tokenKey();
  if ((process.env.BOOKING_CANCELLATION_SECRET?.length ?? 0) < 32 ||
      (process.env.META_WEBHOOK_VERIFY_TOKEN?.length ?? 0) < 20) {
    throw new Error('Segredos do WhatsApp não configurados.');
  }
  return { appId, version, configId };
}

function tokenKey() {
  const key = Buffer.from(process.env.WHATSAPP_TOKEN_KEY ?? '', 'base64');
  if (key.length !== 32) throw new Error('Chave de proteção dos tokens WhatsApp não configurada.');
  return key;
}

function encryptToken(token: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', tokenKey(), iv);
  const bytes = Buffer.concat([cipher.update(token, 'utf8'), cipher.final()]);
  return [iv, cipher.getAuthTag(), bytes].map((part) => part.toString('base64url')).join('.');
}

function decryptToken(ciphertext: string): string {
  const [iv, tag, bytes] = ciphertext.split('.');
  if (!iv || !tag || !bytes) throw new Error('Credencial WhatsApp inválida.');
  const decipher = createDecipheriv('aes-256-gcm', tokenKey(), Buffer.from(iv, 'base64url'));
  decipher.setAuthTag(Buffer.from(tag, 'base64url'));
  return Buffer.concat([decipher.update(Buffer.from(bytes, 'base64url')), decipher.final()]).toString();
}

export async function metaRequest<T>(path: string, token: string, options?: { method?: 'GET' | 'POST'; body?: unknown }): Promise<T> {
  const { appSecret, version } = metaConfig();
  const url = new URL(`https://graph.facebook.com/${version}/${path.replace(/^\//, '')}`);
  url.searchParams.set('appsecret_proof', createHmac('sha256', appSecret).update(token).digest('hex'));
  const response = await fetch(url, {
    method: options?.method ?? 'GET',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: options?.body ? JSON.stringify(options.body) : undefined,
    signal: AbortSignal.timeout(10000),
    cache: 'no-store',
  });
  if (!response.ok) throw new Error(`Meta respondeu com erro ${response.status}.`);
  return response.json() as Promise<T>;
}

export async function exchangeSignupCode(code: string): Promise<{ token: string; expiresAt: string | null }> {
  const { appId, appSecret, version } = metaConfig();
  const url = new URL(`https://graph.facebook.com/${version}/oauth/access_token`);
  url.searchParams.set('client_id', appId);
  url.searchParams.set('client_secret', appSecret);
  url.searchParams.set('code', code);
  const response = await fetch(url, { signal: AbortSignal.timeout(10000), cache: 'no-store' });
  if (!response.ok) throw new Error(`Não foi possível concluir a autorização na Meta (${response.status}).`);
  const result = await response.json() as { access_token?: string; expires_in?: number };
  if (!result.access_token) throw new Error('Meta não retornou autorização para este número.');
  const expiresAt = typeof result.expires_in === 'number' && result.expires_in > 0
    ? new Date(Date.now() + result.expires_in * 1000).toISOString() : null;
  return { token: result.access_token, expiresAt };
}

export async function verifiedMetaNumber(token: string, wabaId: string, phoneId: string): Promise<string> {
  const response = await metaRequest<{ data?: Array<{ id: string; display_phone_number?: string }> }>(
    `${wabaId}/phone_numbers?fields=id,display_phone_number`, token,
  );
  const number = response.data?.find((item) => item.id === phoneId);
  if (!number?.display_phone_number) throw new Error('O número não pertence à conta WhatsApp autorizada.');
  return number.display_phone_number;
}

export async function getShopWhatsAppConnection(shopId: string): Promise<Connection | null> {
  const { data, error } = await calendarDatabase().from('whatsapp_connections')
    .select('barbershop_id,waba_id,phone_number_id,display_phone_number,access_token_ciphertext,token_expires_at,template_status,registration_status')
    .eq('barbershop_id', shopId).maybeSingle();
  if (error) throw error;
  return data as Connection | null;
}

async function findTemplate(token: string, wabaId: string) {
  const result = await metaRequest<{ data?: Array<{ name: string; language: string; status: string }> }>(
    `${wabaId}/message_templates?name=${WHATSAPP_TEMPLATE}&fields=name,language,status`, token,
  );
  return result.data?.find((item) => item.name === WHATSAPP_TEMPLATE && item.language === WHATSAPP_TEMPLATE_LANGUAGE)?.status ?? null;
}

// Meta approves templates asynchronously. Onboarding can succeed while approval is pending.
export async function ensureBookingTemplate(token: string, wabaId: string): Promise<string> {
  const existing = await findTemplate(token, wabaId);
  if (existing) return existing;
  await metaRequest(`${wabaId}/message_templates`, token, {
    method: 'POST',
    body: {
      name: WHATSAPP_TEMPLATE, language: WHATSAPP_TEMPLATE_LANGUAGE, category: 'UTILITY',
      components: [
        { type: 'BODY', text: 'Olá {{1}}, seu agendamento na {{2}} foi recebido. Serviço: {{3}}. Data e hora: {{4}}. Profissional: {{5}}. Endereço: {{6}}. Para cancelar online com pelo menos 3 horas de antecedência, use o botão abaixo.',
          example: { body_text: [['Ana', 'Barbearia', 'Corte', '15/10/2026 às 14:00', 'João', 'Rua Exemplo, 1']] } },
        { type: 'BUTTONS', buttons: [{ type: 'URL', text: 'Cancelar reserva', url: 'https://fluxoreal.net.br/cancelar/{{1}}', example: ['https://fluxoreal.net.br/cancelar/exemplo'] }] },
      ],
    },
  });
  return 'PENDING';
}

export async function refreshBookingTemplate(shopId: string, connection: Connection): Promise<string> {
  if (connection.token_expires_at && Date.parse(connection.token_expires_at) <= Date.now()) return 'TOKEN_EXPIRED';
  const status = await ensureBookingTemplate(decryptToken(connection.access_token_ciphertext), connection.waba_id);
  if (status !== connection.template_status) {
    const { error } = await calendarDatabase().from('whatsapp_connections')
      .update({ template_status: status }).eq('barbershop_id', shopId);
    if (error) throw error;
  }
  return status;
}

export async function bookingSender(shopId: string) {
  const connection = await getShopWhatsAppConnection(shopId);
  if (!connection || connection.registration_status !== 'registered') return null;
  if (connection.token_expires_at && Date.parse(connection.token_expires_at) <= Date.now()) return null;
  const status = connection.template_status === 'APPROVED'
    ? 'APPROVED'
    : await refreshBookingTemplate(shopId, connection);
  if (status !== 'APPROVED') return null;
  return { token: decryptToken(connection.access_token_ciphertext), phoneId: connection.phone_number_id };
}

export function protectMetaToken(token: string) { return encryptToken(token); }
export function connectionToken(connection: Connection) { return decryptToken(connection.access_token_ciphertext); }
