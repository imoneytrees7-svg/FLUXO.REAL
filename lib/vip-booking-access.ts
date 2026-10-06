import 'server-only';
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { calendarDatabase } from '@/lib/calendar-server';

const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

function encryptionKey() {
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!secret) throw new Error('Servidor sem chave de proteção para links VIP.');
  return createHash('sha256').update(`fluxoreal:vip-links:v1:${secret}`).digest();
}

function tokenHash(token: string) {
  return createHash('sha256').update(token).digest('hex');
}

function encrypt(token: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', encryptionKey(), iv);
  const ciphertext = Buffer.concat([cipher.update(token, 'utf8'), cipher.final()]);
  return [iv, cipher.getAuthTag(), ciphertext].map((value) => value.toString('base64url')).join('.');
}

function decrypt(value: string) {
  const [iv, tag, ciphertext] = value.split('.');
  if (!iv || !tag || !ciphertext) throw new Error('Link VIP armazenado inválido.');
  const decipher = createDecipheriv('aes-256-gcm', encryptionKey(), Buffer.from(iv, 'base64url'));
  decipher.setAuthTag(Buffer.from(tag, 'base64url'));
  return Buffer.concat([decipher.update(Buffer.from(ciphertext, 'base64url')), decipher.final()]).toString('utf8');
}

export type VipBookingAccess = { professionalId: string | null; linkId: string };

export async function resolveVipBookingAccess(token: unknown, shopId: string): Promise<VipBookingAccess | null> {
  if (typeof token !== 'string' || !TOKEN_PATTERN.test(token)) return null;
  const { data, error } = await calendarDatabase().from('vip_booking_links')
    .select('id,professional_id').eq('barbershop_id', shopId).eq('token_hash', tokenHash(token))
    .is('revoked_at', null).gt('expires_at', new Date().toISOString()).maybeSingle();
  if (error) throw error;
  if (!data) return null;
  if (data.professional_id) {
    const { data: professional, error: professionalError } = await calendarDatabase().from('professionals')
      .select('id').eq('id', data.professional_id).eq('barbershop_id', shopId)
      .eq('active', true).eq('only_fixed_clients', true).maybeSingle();
    if (professionalError) throw professionalError;
    if (!professional) return null;
  }
  return { linkId: data.id, professionalId: data.professional_id };
}

export async function getOrCreateVipBookingLink(shopId: string, professionalId: string | null, userId: string) {
  const db = calendarDatabase();
  const query = db.from('vip_booking_links').select('id,token_encrypted,expires_at')
    .eq('barbershop_id', shopId).is('revoked_at', null).gt('expires_at', new Date().toISOString());
  const { data: existing, error: lookupError } = professionalId
    ? await query.eq('professional_id', professionalId).maybeSingle()
    : await query.is('professional_id', null).maybeSingle();
  if (lookupError) throw lookupError;
  if (existing) {
    try {
      return { token: decrypt(existing.token_encrypted), expiresAt: existing.expires_at };
    } catch {
      // A damaged/old encrypted token is rotated below; the old hash stays unusable after revocation.
    }
  }

  let revokeQuery = db.from('vip_booking_links').update({ revoked_at: new Date().toISOString() })
    .eq('barbershop_id', shopId).is('revoked_at', null);
  revokeQuery = professionalId ? revokeQuery.eq('professional_id', professionalId) : revokeQuery.is('professional_id', null);
  const { error: revokeError } = await revokeQuery;
  if (revokeError) throw revokeError;

  const token = randomBytes(32).toString('base64url');
  const expiresAt = new Date(Date.now() + 180 * 24 * 60 * 60 * 1000).toISOString();
  const { error: insertError } = await db.from('vip_booking_links').insert({
    barbershop_id: shopId, professional_id: professionalId, token_hash: tokenHash(token),
    token_encrypted: encrypt(token), expires_at: expiresAt, created_by: userId,
  });
  if (insertError) throw insertError;
  return { token, expiresAt };
}
