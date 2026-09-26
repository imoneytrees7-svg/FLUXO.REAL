'use client';

import { useState } from 'react';
import { Sidebar } from '@/components/layout/sidebar';
import { Header } from '@/components/layout/header';
import { BottomNav } from '@/components/layout/bottom-nav';
import { MobileDrawer } from '@/components/layout/mobile-drawer';
import { BillingGate } from '@/components/auth/billing-gate';

export function AppShell({ children }: { children: React.ReactNode }) {
  const [drawerOpen, setDrawerOpen] = useState(false);

  return (
    <div className="min-h-screen bg-chumbo-900">
      <Sidebar />
      <MobileDrawer open={drawerOpen} onOpenChange={setDrawerOpen} />

      <div className="lg:pl-64 flex flex-col min-h-screen">
        <Header />
        {/* pb-20 on mobile so content clears the bottom nav */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 pb-24 lg:pb-8"><BillingGate>{children}</BillingGate></main>
      </div>

      <BottomNav onMore={() => setDrawerOpen(true)} />
    </div>
  );
}
