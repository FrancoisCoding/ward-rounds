import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { boneArtifactSchema, captureWidths } from '../lib/skeleton-bones';
import { CapturedLoading } from '../app/components/loading/captured-layout';
import { CapturedQuizLoading } from '../app/components/loading/captured-quiz';
import { CapturedVocabularyLoading } from '../app/components/loading/captured-vocabulary';
import { CapturedDiscoveryLoading } from '../app/components/loading/captured-discovery';
import { CapturedProgressLoading } from '../app/components/loading/captured-progress';
import { CapturedOwnerQuizLoading } from '../app/components/loading/captured-owner-quiz';
import { CapturedSourceLoading } from '../app/components/loading/captured-source';
import { CapturedMaterialsLoading } from '../app/components/loading/captured-materials';
import { CapturedReviewLoading } from '../app/components/loading/captured-review';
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

test('quiz and vocabulary loading regions render inert geometry without browser APIs', () => {
  const regions = [
    createElement(CapturedQuizLoading, { part: 'library', label: 'Loading quiz builder' }),
    createElement(CapturedQuizLoading, { part: 'history', label: 'Loading quiz history' }),
    createElement(CapturedVocabularyLoading, {
      part: 'library',
      label: 'Loading vocabulary builder',
    }),
    createElement(CapturedVocabularyLoading, { part: 'cards', label: 'Loading activities' }),
  ];
  for (const region of regions) {
    const html = renderToStaticMarkup(region);
    assert.ok(html.includes('<svg'));
    assert.ok(html.includes('<rect'));
    assert.ok(!html.includes('Example'));
    assert.ok(!html.includes('<button'));
    assert.ok(!html.includes('<input'));
  }
});

test('unavailable geometry keeps a useful motion-free noninteractive fallback', () => {
  const html = renderToStaticMarkup(
    createElement(CapturedLoading, {
      label: 'Loading quiz history',
      name: 'quiz-history',
      expanded: null,
      collapsed: null,
      isCompact: true,
    }),
  );
  assert.ok(html.includes('Loading quiz history'));
  assert.ok(html.includes('animate-none'));
  assert.ok(!html.includes('<svg'));
  assert.ok(!html.includes('<button'));
});

test('review geometry is present in server HTML with no card fronts, controls, or answers', () => {
  const html = renderToStaticMarkup(
    createElement(CapturedReviewLoading, { label: 'Loading review' }),
  );
  assert.ok(html.includes('data-captured-layout="vocabulary-review"'));
  assert.ok(html.includes('<rect'));
  assert.ok(!html.includes('Example'));
  assert.ok(!html.includes('<button'));
  assert.ok(!html.includes('<input'));
});

test('materials server geometry reserves source rows without interactive controls or source text', () => {
  const html = renderToStaticMarkup(
    createElement(CapturedMaterialsLoading, { label: 'Loading materials' }),
  );
  assert.ok(html.includes('data-captured-layout="materials"'));
  assert.ok(html.includes('<rect'));
  assert.ok(!html.includes('Example'));
  assert.ok(!html.includes('<input'));
  assert.ok(!html.includes('<button'));
  assert.ok(!html.includes('<summary'));
});

test('source review server geometry contains no source content, URLs, or controls', () => {
  const html = renderToStaticMarkup(
    createElement(CapturedSourceLoading, { label: 'Loading source' }),
  );
  assert.ok(html.includes('data-captured-layout="source-review"'));
  assert.ok(html.includes('<rect'));
  assert.ok(!html.includes('Example'));
  assert.ok(!html.includes('href='));
  assert.ok(!html.includes('<button'));
});

test('owner detail and publication bones render server-side without questions or sharing controls', () => {
  for (const part of ['details', 'publication'] as const) {
    const html = renderToStaticMarkup(
      createElement(CapturedOwnerQuizLoading, { part, label: 'Loading quiz' }),
    );
    assert.ok(
      html.includes(
        'data-captured-layout="' + (part === 'details' ? 'owner-quiz' : 'quiz-publication') + '"',
      ),
    );
    assert.ok(html.includes('<rect'));
    assert.ok(!html.includes('Example'));
    assert.ok(!html.includes('<input'));
    assert.ok(!html.includes('<button'));
    assert.ok(!html.includes('<form'));
    assert.ok(!html.includes('href='));
  }
});

test('independent plan and history skeletons contain geometry without student data or writable controls', () => {
  for (const part of ['plan', 'history', 'results', 'charts'] as const) {
    const html = renderToStaticMarkup(
      createElement(CapturedProgressLoading, { part, label: 'Loading progress' }),
    );
    assert.ok(
      html.includes(
        'data-captured-layout="' + (part === 'plan' ? 'study-plan' : 'progress-' + part) + '"',
      ),
    );
    assert.ok(html.includes('<rect'));
    assert.ok(!html.includes('Example'));
    assert.ok(!html.includes('<form'));
    assert.ok(!html.includes('<input'));
    assert.ok(!html.includes('<button'));
    assert.ok(!html.includes('href='));
  }
});

test('Discovery server geometry renders only the resolved shell and search state without fake cards or controls', () => {
  for (const showFeatured of [true, false]) {
    for (const isGuest of [true, false]) {
      const html = renderToStaticMarkup(
        createElement(CapturedDiscoveryLoading, {
          showFeatured,
          isGuest,
          label: 'Loading quizzes',
        }),
      );
      const name =
        (showFeatured ? 'discovery-featured' : 'discovery-search') + (isGuest ? '-guest' : '');
      assert.ok(html.includes('data-captured-layout="' + name + '"'));
      assert.equal((html.match(/data-captured-layout=/g) ?? []).length, 1);
      assert.ok(html.includes('<rect'));
      assert.ok(!html.includes('Example'));
      assert.ok(!html.includes('<form'));
      assert.ok(!html.includes('<input'));
      assert.ok(!html.includes('<button'));
      assert.ok(!html.includes('href='));
    }
  }
});
