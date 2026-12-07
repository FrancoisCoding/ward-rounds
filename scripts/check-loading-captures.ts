import { readFileSync } from 'node:fs';
import { z } from 'zod';
import { boneArtifactSchema, captureWidths, captureLayouts } from '../lib/skeleton-bones';
import { captureSourceHashes } from './loading-capture-manifest';

const folder = 'app/components/loading/bones/';
const manifest = z
  .record(z.string(), z.string().regex(/^[a-f0-9]{64}$/))
  .parse(JSON.parse(readFileSync(folder + 'sources.json', 'utf8')));
for (const [path, hash] of Object.entries(captureSourceHashes())) {
  if (manifest[path] !== hash) {
    throw new Error('Loading capture is stale for ' + path + '. Run npm run skeleton:capture.');
  }
}
for (const layout of captureLayouts) {
  for (const state of ['expanded', 'collapsed']) {
    const name = layout + '-' + state;
    const artifact = boneArtifactSchema.parse(
      JSON.parse(readFileSync(folder + name + '.bones.json', 'utf8')),
    );
    for (const width of captureWidths) {
      if (artifact.breakpoints[String(width)]?.name !== name) {
        throw new Error('Missing loading frame: ' + name + ':' + width);
      }
    }
  }
}
