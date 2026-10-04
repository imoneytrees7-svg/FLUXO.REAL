export const dynamic = 'force-dynamic';

import { Suspense } from 'react';
import { UnifiedLogin } from '@/components/auth/unified-login';

async function LoginContent({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const resolvedSearchParams = await searchParams;
  const area = typeof resolvedSearchParams.area === 'string' ? resolvedSearchParams.area : undefined;
  const redirectTo = typeof resolvedSearchParams.redirect === 'string' ? resolvedSearchParams.redirect : undefined;
  const manual = resolvedSearchParams.manual === '1';
  return <UnifiedLogin redirectTo={redirectTo ?? null} manual={manual} presetAccountType={area === 'admin' ? 'owner' : undefined} />;
}

export default function LoginPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return (
    <Suspense>
      <LoginContent searchParams={searchParams} />
    </Suspense>
  );
}
