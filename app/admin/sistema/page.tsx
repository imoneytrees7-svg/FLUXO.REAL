import { redirect } from 'next/navigation';
import { createSupabaseServerClient } from '@/lib/supabase-server';
import { PlatformAdminDashboard } from '@/components/platform-admin/platform-admin-dashboard';

export const dynamic = 'force-dynamic';

export default async function PlatformAdminPage() {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/login?redirect=/admin/sistema');

  const { data: admin, error } = await supabase
    .from('platform_admins')
    .select('user_id')
    .eq('user_id', user.id)
    .maybeSingle();

  if (error || !admin) redirect('/admin/dashboard');
  return <PlatformAdminDashboard />;
}
