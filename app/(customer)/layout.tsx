'use client';

import { ClientGate } from '@/components/auth/client-gate';

export default function CustomerLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-chumbo-950 text-zinc-100 antialiased">
      <ClientGate>{children}</ClientGate>
    </div>
  );
}
