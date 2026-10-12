import './globals.css';
import type { Metadata } from 'next';
import { Fraunces, Inter } from 'next/font/google';
import Script from 'next/script';
import { Toaster } from '@/components/ui/toaster';
import { GoogleAnalytics } from '@/components/analytics/google-analytics';

const fraunces = Fraunces({
  subsets: ['latin'],
  variable: '--font-fraunces',
  display: 'swap',
  weight: ['600', '700', '800', '900'],
});

const geistSans = Inter({
  subsets: ['latin'],
  variable: '--font-geist-sans',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Fluxo Real — Gestão Inteligente para Barbearias',
  description:
    'Plataforma B2B2C para gestão financeira, agenda e retenção de clientes da sua barbearia.',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="pt-BR" className={`${fraunces.variable} ${geistSans.variable}`}>
      <body className="font-sans antialiased">
        <Script
          src="https://app.secureprivacy.ai/script/6acba5beba1c3c421efb83d0.js"
          strategy="beforeInteractive"
        />
        {children}
        <GoogleAnalytics measurementId={process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID} />
        <Toaster />
      </body>
    </html>
  );
}
