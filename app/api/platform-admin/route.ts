import { NextResponse, type NextRequest } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase-server';

export const dynamic = 'force-dynamic';

function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } });
}

async function authorizedClient() {
  const supabase = await createSupabaseServerClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return { supabase: null, status: 401 } as const;

  const { data: admin, error } = await supabase
    .from('platform_admins')
    .select('user_id')
    .eq('user_id', user.id)
    .maybeSingle();
  if (error || !admin) return { supabase: null, status: 403 } as const;
  return { supabase, status: 200 } as const;
}

export async function GET() {
  const auth = await authorizedClient();
  if (!auth.supabase) return json({ error: auth.status === 401 ? 'Faça login para continuar.' : 'Acesso restrito ao administrador da plataforma.' }, auth.status);

  const { data, error } = await auth.supabase.rpc('platform_admin_dashboard_data');
  if (error) {
    console.error('[platform-admin] Não foi possível carregar os dados:', error.message);
    return json({ error: 'Não foi possível carregar os dados da plataforma.' }, 500);
  }
  return json(data);
}

export async function POST(request: NextRequest) {
  const origin = request.headers.get('origin');
  const host = request.headers.get('x-forwarded-host') ?? request.headers.get('host');
  if (!origin || !host) return json({ error: 'Origem inválida.' }, 403);
  try {
    if (new URL(origin).host !== host) return json({ error: 'Origem inválida.' }, 403);
  } catch {
    return json({ error: 'Origem inválida.' }, 403);
  }

  const auth = await authorizedClient();
  if (!auth.supabase) return json({ error: auth.status === 401 ? 'Faça login para continuar.' : 'Acesso restrito ao administrador da plataforma.' }, auth.status);

  let body: unknown;
  try { body = await request.json(); } catch { return json({ error: 'Solicitação inválida.' }, 400); }
  if (!body || typeof body !== 'object' || !('action' in body) || !('userId' in body)) {
    return json({ error: 'Solicitação inválida.' }, 400);
  }
  const { action, userId } = body as { action?: unknown; userId?: unknown };
  if (action !== 'approve_user' || typeof userId !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(userId)) {
    return json({ error: 'Ação ou usuário inválido.' }, 400);
  }

  const { error } = await auth.supabase.rpc('platform_admin_approve_user', { p_user_id: userId });
  if (error) {
    const conflict = error.code === 'P0002';
    return json({ error: conflict ? 'Este usuário já foi processado.' : 'Não foi possível aprovar o usuário.' }, conflict ? 409 : 500);
  }
  return json({ ok: true });
}
