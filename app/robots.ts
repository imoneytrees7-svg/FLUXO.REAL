import type { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: '*', allow: '/', disallow: ['/api/', '/login', '/admin/', '/dashboard/', '/unidades'] }],
    sitemap: 'https://www.fluxoreal.net.br/sitemap.xml',
  };
}
