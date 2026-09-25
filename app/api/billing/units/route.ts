import { NextResponse } from 'next/server';
import { authenticatedOwner, billingDatabase, billingEnabled } from '@/lib/billing-server';
import { createSupabaseServerClient } from '@/lib/supabase-server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const owner = await authenticatedOwner();
  if (!owner) return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 });
  if (!billingEnabled()) return NextResponse.json({ currentId: owner.shopId, units: [] });
  const { data: memberships, error } = await createSupabaseServerClient()
    .from('owner_shops').select('barbershop_id').eq('owner_id', owner.id);
  if (error) return NextResponse.json({ error: 'Não foi possível consultar unidades.' }, { status: 503 });
  const ids = (memberships ?? []).map(row => row.barbershop_id as string);
  if (!ids.length) return NextResponse.json({ units: [] });
  const { data: units, error: unitsError } = await billingDatabase().from('barbershops')
    .select('id, name, slug, billing_root_id').in('id', ids);
  if (unitsError) return NextResponse.json({ error: 'Não foi possível consultar unidades.' }, { status: 503 });
  return NextResponse.json({
    currentId: owner.shopId,
    units: (units ?? []).filter(unit => (unit.billing_root_id || unit.id) === owner.rootId)
      .map(unit => ({ id: unit.id, name: unit.name, slug: unit.slug })),
  }, { headers: { 'Cache-Control': 'no-store' } });
}
