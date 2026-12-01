import type { MetadataRoute } from 'next';
import { siteUrl } from './site-metadata';

export default function sitemap(): MetadataRoute.Sitemap {
  return ['/', '/sample'].map(path => ({ url: new URL(path, siteUrl).href }));
}
