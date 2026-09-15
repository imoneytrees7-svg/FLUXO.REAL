export const dynamic = 'force-dynamic';

import { AuthGate } from '@/components/auth/auth-gate';
import { AdminDashboard } from '@/components/dashboard/admin-dashboard';

export default function AdminDashboardRoute() {
  return (
    <AuthGate requireAdmin>
      <AdminDashboard />
    </AuthGate>
  );
}
