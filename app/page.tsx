import type { Metadata } from 'next';
import { HomeExperience } from '@/components/home/home-experience';
import { MarketingLanding } from '@/components/marketing/marketing-landing';

const siteUrl = 'https://www.fluxoreal.net.br';
const description = 'Fluxo Real: gestão para barbearias e salões de beleza com agenda online, clientes, equipe e controle da operação em um só lugar. Conheça os planos Starter, Pro VIP e Empire.';

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: 'Fluxo Real | Gestão para barbearias e salões de beleza',
  description,
  alternates: { canonical: '/' },
  openGraph: {
    type: 'website', locale: 'pt_BR', url: siteUrl, siteName: 'Fluxo Real',
    title: 'Fluxo Real | Seu negócio em fluxo, no seu ritmo',
    description,
    images: [{ url: '/fluxo-real-hero.webp', width: 1376, height: 768, alt: 'Interior de barbearia — Fluxo Real' }],
  },
  twitter: { card: 'summary_large_image', title: 'Fluxo Real | Gestão para negócios de beleza', description, images: ['/fluxo-real-hero.webp'] },
  robots: { index: true, follow: true },
};

const structuredData = {
  '@context': 'https://schema.org',
  '@graph': [
    { '@type': 'Organization', name: 'Fluxo Real', url: siteUrl },
    { '@type': 'WebSite', name: 'Fluxo Real', url: siteUrl, inLanguage: 'pt-BR' },
    {
      '@type': 'SoftwareApplication', name: 'Fluxo Real', url: siteUrl,
      applicationCategory: 'BusinessApplication', operatingSystem: 'Web',
      description: 'Plataforma de gestão para barbearias e salões de beleza com agenda online e acompanhamento da operação.',
      inLanguage: 'pt-BR',
    },
  ],
};

export default function HomePage() {
  // A JSON string containing `</script>` can terminate the HTML script element.
  // Escaping '<' keeps future user-derived structured data inert as well.
  const jsonLd = JSON.stringify(structuredData).replace(/</g, '\\u003c');
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd }} />
      <HomeExperience landing={<MarketingLanding />} />
    </>
  );
}
