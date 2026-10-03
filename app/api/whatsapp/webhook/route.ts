import { createHmac, timingSafeEqual } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { calendarDatabase } from '@/lib/calendar-server';
import { readLimitedBody } from '@/lib/request-body';

export const runtime = 'nodejs';

export async function GET(request: NextRequest) {
  const token = process.env.META_WEBHOOK_VERIFY_TOKEN;
  const query = request.nextUrl.searchParams;
  if (!token || query.get('hub.mode') !== 'subscribe' || query.get('hub.verify_token') !== token) {
    return new NextResponse('Invalid verification', { status: 403 });
  }
  return new NextResponse(query.get('hub.challenge') ?? '', { headers: { 'Content-Type': 'text/plain' } });
}

export async function POST(request: NextRequest) {
  const appSecret = process.env.META_APP_SECRET;
  const signature = request.headers.get('x-hub-signature-256');
  const body = await readLimitedBody(request, 1024 * 1024);
  if (!body.ok) return new NextResponse('Request body too large or invalid', { status: body.status });
  const rawBody = body.body;
  const expected = appSecret && `sha256=${createHmac('sha256', appSecret).update(rawBody).digest('hex')}`;
  if (!expected || !signature || signature.length !== expected.length ||
      !timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) {
    return new NextResponse('Invalid signature', { status: 403 });
  }

  let payload: {
    entry?: Array<{ id?: string; changes?: Array<{ field?: string; value?: {
      metadata?: { phone_number_id?: string };
      statuses?: Array<{ id?: string; status?: string }>;
    } }> }>;
  };
  try { payload = JSON.parse(rawBody.toString('utf8')); }
  catch { return new NextResponse('Invalid JSON', { status: 400 }); }

  if (payload.entry?.length) {
    const db = calendarDatabase();
    for (const entry of payload.entry) {
      for (const change of entry.changes ?? []) {
        if (change.field !== 'messages' || !entry.id || !change.value?.metadata?.phone_number_id) continue;
        const { data: connection } = await db.from('whatsapp_connections')
          .select('barbershop_id').eq('waba_id', entry.id)
          .eq('phone_number_id', change.value.metadata.phone_number_id).maybeSingle();
        if (!connection) continue;
        for (const delivery of change.value.statuses ?? []) {
          if (!delivery.id || !['sent', 'delivered', 'read', 'failed'].includes(delivery.status ?? '')) continue;
          const { error: insertError } = await db.from('whatsapp_message_deliveries').upsert({
            meta_message_id: delivery.id, barbershop_id: connection.barbershop_id,
            status: delivery.status, updated_at: new Date().toISOString(),
          }, { onConflict: 'meta_message_id', ignoreDuplicates: true });
          if (insertError) return new NextResponse('Could not store delivery status', { status: 503 });
          const { error } = await db.from('whatsapp_message_deliveries').update({
            status: delivery.status, updated_at: new Date().toISOString(),
          }).eq('meta_message_id', delivery.id).eq('barbershop_id', connection.barbershop_id);
          if (error) return new NextResponse('Could not update delivery status', { status: 503 });
        }
      }
    }
  }
  return NextResponse.json({ success: true });
}
