export const dynamic = 'force-dynamic';

import { AuthGate } from '@/components/auth/auth-gate';

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <AuthGate requireAdmin>{children}</AuthGate>;
}
