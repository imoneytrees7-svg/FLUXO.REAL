'use client';

import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { Sidebar } from '@/components/layout/sidebar';
import { Header } from '@/components/layout/header';
import { BottomNav } from '@/components/layout/bottom-nav';
import { MobileDrawer } from '@/components/layout/mobile-drawer';
import { getShopSettings, subscribeShopSettings } from '@/lib/settings-service';
import { hexToRgb, isValidHex, readableOn, shade } from '@/lib/color';

type ThemeStyle = CSSProperties & Record<`--${string}`, string>;

export function AppShell({ children }: { children: React.ReactNode }) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [primaryColor, setPrimaryColor] = useState(() => getShopSettings().primaryColor);
  const [backgroundColor, setBackgroundColor] = useState(() => getShopSettings().backgroundColor);

  useEffect(() => subscribeShopSettings(() => {
    const settings = getShopSettings();
    setPrimaryColor(settings.primaryColor);
    setBackgroundColor(settings.backgroundColor);
  }), []);

  const themeStyle = useMemo<ThemeStyle>(() => {
    const primary = isValidHex(primaryColor) ? primaryColor : '#D97706';
    const background = isValidHex(backgroundColor) ? backgroundColor : '#1C1917';
    const backgroundTones = background.toLowerCase() === '#1c1917'
      ? { deep: '#0C0A09', base: '#1C1917', raised: '#292524', high: '#44403C' }
      : { deep: shade(background, -55), base: background, raised: shade(background, 14), high: shade(background, 28) };
    const foreground = readableOn(backgroundTones.raised);
    const muted = foreground === '#0C0A09' ? '#57534E' : '#A8A29E';
    const deepRgb = hexToRgb(backgroundTones.deep);
    const baseRgb = hexToRgb(backgroundTones.base);
    const raisedRgb = hexToRgb(backgroundTones.raised);
    const highRgb = hexToRgb(backgroundTones.high);
    const dashboardTones = {
      '--dashboard-bg-950-rgb': `${deepRgb.r} ${deepRgb.g} ${deepRgb.b}`,
      '--dashboard-bg-900-rgb': `${baseRgb.r} ${baseRgb.g} ${baseRgb.b}`,
      '--dashboard-bg-800-rgb': `${raisedRgb.r} ${raisedRgb.g} ${raisedRgb.b}`,
      '--dashboard-bg-700-rgb': `${highRgb.r} ${highRgb.g} ${highRgb.b}`,
      '--dashboard-fg': foreground,
      '--dashboard-muted': muted,
    };
    if (primary.toLowerCase() === '#d97706') {
      return {
        ...dashboardTones,
        '--couro-300': '#FCD34D',
        '--couro-500': '#F59E0B',
        '--couro-600': '#D97706',
        '--couro-700': '#B45309',
        '--couro-900': '#78350F',
        '--couro-on': '#1C1917',
      };
    }
    return {
      ...dashboardTones,
      '--couro-300': shade(primary, 55),
      '--couro-500': shade(primary, 11),
      '--couro-600': primary,
      '--couro-700': shade(primary, -34),
      '--couro-900': shade(primary, -65),
      '--couro-on': readableOn(primary),
    };
  }, [primaryColor, backgroundColor]);

  return (
    <div className="dashboard-brand-theme min-h-screen bg-chumbo-900" style={{ ...themeStyle, backgroundColor: 'rgb(var(--dashboard-bg-900-rgb))' }}>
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
