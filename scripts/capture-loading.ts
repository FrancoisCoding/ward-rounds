import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve, join } from 'node:path';
import { boneArtifactSchema, captureWidths, captureLayouts } from '../lib/skeleton-bones';
import { captureSourceHashes } from './loading-capture-manifest';

const output = mkdtempSync(join(tmpdir(), 'ward-rounds-bones-'));
const origin = 'http://127.0.0.1:3141/design-preview/skeletons';
const widths = captureWidths;
execFileSync(
  process.execPath,
  [
    'node_modules/boneyard-js/bin/cli.js',
    'build',
    ...captureLayouts.flatMap((layout) => [
      origin + '?layout=' + layout,
      origin + '?layout=' + layout + '&sidebar=collapsed',
    ]),
    '--out',
    output,
    '--breakpoints',
    widths.join(','),
    '--no-scan',
    '--wait',
    '1000',
  ],
  { stdio: 'inherit' },
);
for (const layout of captureLayouts) {
  for (const state of ['expanded', 'collapsed']) {
    const name = layout + '-' + state;
    const filename = name + '.bones.json';
    const artifact = boneArtifactSchema.parse(
      JSON.parse(readFileSync(join(output, filename), 'utf8')),
    );
    for (const width of widths) {
      const frame = artifact.breakpoints[String(width)];
      if (!frame || frame.name !== name)
        throw new Error('Missing captured layout: ' + name + ':' + width);
    }
    writeFileSync(
      resolve('app/components/loading/bones', filename),
      JSON.stringify(artifact, null, 2) + '\n',
      'utf8',
    );
  }
}

writeFileSync(
  resolve('app/components/loading/bones/sources.json'),
  JSON.stringify(captureSourceHashes(), null, 2) + '\n',
  'utf8',
);
