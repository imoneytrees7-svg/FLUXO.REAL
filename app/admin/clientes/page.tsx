'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

export default function AdminClientesRedirectPage() {
  const router = useRouter();

  useEffect(() => {
    router.replace('/clientes');
  }, [router]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-chumbo-900">
      <div className="h-8 w-8 animate-spin rounded-full border-2 border-chumbo-700 border-t-couro-500" />
    </div>
  );
}
