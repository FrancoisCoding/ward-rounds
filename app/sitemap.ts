import type { MetadataRoute } from 'next';
import { siteUrl } from './site-metadata';
import { trustPages } from '@/lib/trust-content';

export default function sitemap(): MetadataRoute.Sitemap {
  const policies = ['/trust', ...trustPages.map((page) => '/trust/' + page.slug)];
  return ['/', '/sample', '/discover', ...policies].map((path) => ({
    url: new URL(path, siteUrl).href,
  }));
}
