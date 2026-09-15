export const dynamic = 'force-dynamic';

import { Suspense } from 'react';
import { UnifiedLogin } from '@/components/auth/unified-login';

function LoginContent({ searchParams }: { searchParams: Record<string, string | string[] | undefined> }) {
  const area = typeof searchParams.area === 'string' ? searchParams.area : undefined;
  const redirectTo = typeof searchParams.redirect === 'string' ? searchParams.redirect : undefined;
  return <UnifiedLogin redirectTo={redirectTo ?? null} presetAccountType={area === 'admin' ? 'owner' : undefined} />;
}

export default function LoginPage({ searchParams }: { searchParams: Record<string, string | string[] | undefined> }) {
  return (
    <Suspense>
      <LoginContent searchParams={searchParams} />
    </Suspense>
  );
}
