import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { boneArtifactSchema, captureWidths } from '../lib/skeleton-bones';
import { CapturedOverviewLoading } from '../app/components/loading/captured-overview';
import expanded from '../app/components/loading/bones/study-overview-expanded.bones.json';

test('captured skeleton server rendering includes geometry without browser APIs or fixture text', () => {
  const html = renderToStaticMarkup(
    createElement(CapturedOverviewLoading, { label: 'Loading overview' }),
  );
  assert.ok(html.includes('<svg'));
  assert.ok(html.includes('<rect'));
  assert.ok(html.includes('aria-hidden="true"'));
  assert.ok(!html.includes('Example'));
  assert.ok(!html.includes('<button'));
  assert.ok(!html.includes('<a '));
});

test('artifact boundary rejects missing frames, non-finite geometry, and embedded content', () => {
  assert.ok(boneArtifactSchema.safeParse(expanded).success);
  assert.ok(!boneArtifactSchema.safeParse({ breakpoints: {} }).success);
  const artifact = boneArtifactSchema.parse(expanded);
  const first = artifact.breakpoints[String(captureWidths[0])];
  assert.ok(first);
  assert.ok(
    !boneArtifactSchema.safeParse({
      breakpoints: {
        ...artifact.breakpoints,
        [captureWidths[0]]: { ...first, height: Infinity },
      },
    }).success,
  );
  assert.ok(
    !boneArtifactSchema.safeParse({ ...artifact, sourceText: 'Untrusted content' }).success,
  );
});
