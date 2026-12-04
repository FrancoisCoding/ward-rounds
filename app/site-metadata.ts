import type { Metadata } from 'next';

export const siteUrl = new URL(process.env.WARD_ROUNDS_SITE_URL
  || `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL ?? 'ward-rounds.vercel.app'}`);

export function privateMetadata(title: string, description: string): Metadata {
  return { title: { absolute: title + ' | Ward Rounds' }, description, robots: { index: false, follow: false } };
}
