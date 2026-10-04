'use client';

import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { Sidebar } from '@/components/layout/sidebar';
import { Header } from '@/components/layout/header';
import { BottomNav } from '@/components/layout/bottom-nav';
import { MobileDrawer } from '@/components/layout/mobile-drawer';
import { getShopSettings, subscribeShopSettings } from '@/lib/settings-service';
import { shade } from '@/lib/color';
import { isValidHex } from '@/lib/color';

type ThemeStyle = CSSProperties & Record<`--${string}`, string>;

export function AppShell({ children }: { children: React.ReactNode }) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [primaryColor, setPrimaryColor] = useState(() => getShopSettings().primaryColor);

  useEffect(() => subscribeShopSettings(() => {
    setPrimaryColor(getShopSettings().primaryColor);
  }), []);

  const themeStyle = useMemo<ThemeStyle>(() => {
    const primary = isValidHex(primaryColor) ? primaryColor : '#D97706';
    if (primary.toLowerCase() === '#d97706') {
      return {
        '--couro-300': '#FCD34D',
        '--couro-500': '#F59E0B',
        '--couro-600': '#D97706',
        '--couro-700': '#B45309',
        '--couro-900': '#78350F',
      };
    }
    return {
      '--couro-300': shade(primary, 55),
      '--couro-500': shade(primary, 11),
      '--couro-600': primary,
      '--couro-700': shade(primary, -34),
      '--couro-900': shade(primary, -65),
    };
  }, [primaryColor]);

  return (
    <div className="min-h-screen bg-chumbo-900" style={themeStyle}>
      <Sidebar />
      <MobileDrawer open={drawerOpen} onOpenChange={setDrawerOpen} />

      <div className="lg:pl-64 flex flex-col min-h-screen">
        <Header />
        {/* pb-20 on mobile so content clears the bottom nav */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 pb-24 lg:pb-8">{children}</main>
      </div>

      <BottomNav onMore={() => setDrawerOpen(true)} />
    </div>
  );
}
