import type { MetadataRoute } from 'next';

export default function sitemap(): MetadataRoute.Sitemap {
  return [{ url: 'https://www.fluxoreal.net.br/', changeFrequency: 'weekly', priority: 1 }];
}
