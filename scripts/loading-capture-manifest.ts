import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

export const captureSources = [
  'app/study/overview-view.tsx',
  'app/components/study-number.tsx',
  'app/components/ui/button.tsx',
  'app/components/ui/sidebar.tsx',
  'app/design-preview/skeletons/fixture.tsx',
  'app/application.css',
  'app/styles.css',
] as const;

/** Fingerprint the actual presentation and shared styles used for local Boneyard capture. */
export function captureSourceHashes() {
  return Object.fromEntries(
    captureSources.map((path) => [
      path,
      createHash('sha256').update(readFileSync(path, 'utf8').replace(/\r\n/g, '\n')).digest('hex'),
    ]),
  );
}
