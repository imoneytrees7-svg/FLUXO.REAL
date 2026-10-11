'use client';

import Script from 'next/script';
import { usePathname } from 'next/navigation';
import { useEffect } from 'react';

declare global {
  interface Window {
    dataLayer: unknown[][];
    gtag: (...args: unknown[]) => void;
    __fluxoRealGaConfigured?: boolean;
  }
}

export function trackGoogleAnalyticsEvent(
  eventName: string,
  params?: Record<string, string | number | boolean>,
) {
  if (typeof window === 'undefined' || !window.gtag) return;
  window.gtag('event', eventName, params ?? {});
}

type GoogleAnalyticsProps = {
  measurementId?: string;
};

export function GoogleAnalytics({ measurementId }: GoogleAnalyticsProps) {
  const pathname = usePathname();
  const validMeasurementId =
    measurementId && /^G-[A-Z0-9]+$/.test(measurementId) ? measurementId : null;

  useEffect(() => {
    if (!validMeasurementId || !pathname) return;

    window.dataLayer = window.dataLayer || [];
    window.gtag =
      window.gtag ||
      function gtag(...args: unknown[]) {
        window.dataLayer.push(args);
      };

    if (!window.__fluxoRealGaConfigured) {
      window.gtag('js', new Date());
      window.gtag('config', validMeasurementId, { send_page_view: false });
      window.__fluxoRealGaConfigured = true;
    }

    // Do not send query strings: they can accidentally contain personal data.
    window.gtag('event', 'page_view', { page_path: pathname });
  }, [pathname, validMeasurementId]);

  if (!validMeasurementId) return null;

  return (
    <Script
      src={`https://www.googletagmanager.com/gtag/js?id=${validMeasurementId}`}
      strategy="afterInteractive"
    />
  );
}
