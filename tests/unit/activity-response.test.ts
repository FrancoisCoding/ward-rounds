import assert from 'node:assert/strict';
import { test } from 'node:test';
import { z } from 'zod';
import { send } from '../../app/study/requests';
import { reply, fail } from '../../lib/server/http';
import { activityKindHeader, activityStatusHeader } from '../../lib/study-activities';

test('presentation headers preserve private JSON and never weaken cache controls', async () => {
  const response = reply({ kind: 'vocabulary', status: 'completed' }, 200, {
    [activityKindHeader]: 'vocabulary',
    [activityStatusHeader]: 'completed',
    'Cache-Control': 'public, max-age=3600',
  });
  assert.equal(response.headers.get('cache-control'), 'private, no-store');
  assert.equal(response.headers.get(activityKindHeader), 'vocabulary');
  assert.equal(response.headers.get(activityStatusHeader), 'completed');
  assert.deepEqual(await response.json(), { kind: 'vocabulary', status: 'completed' });
  const error = fail('Activity not found.', 404);
  assert.equal(error.headers.get(activityKindHeader), null);
  assert.equal(error.headers.get(activityStatusHeader), null);
});

test('successful metadata is observed before a delayed body without consuming that body', async () => {
  const originalFetch = globalThis.fetch;
  let releaseBody: () => void = () => {};
  let hasClosed = false;
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      releaseBody = () => {
        if (hasClosed) return;
        hasClosed = true;
        controller.enqueue(new TextEncoder().encode('{"saved":true}'));
        controller.close();
      };
    },
  });
  globalThis.fetch = async () =>
    new Response(body, {
      headers: {
        [activityKindHeader]: 'vocabulary',
        [activityStatusHeader]: 'completed',
      },
    });
  let observed = '';
  const result = send('/test', z.object({ saved: z.boolean() }), undefined, (headers) => {
    observed = headers.get(activityKindHeader) ?? '';
  });
  try {
    await new Promise<void>((resolve) => setImmediate(resolve));
    assert.equal(observed, 'vocabulary');
    assert.equal(hasClosed, false);
    releaseBody();
    assert.deepEqual(await result, { saved: true });
  } finally {
    globalThis.fetch = originalFetch;
    releaseBody();
    await result.catch(() => null);
  }
});

test('error response metadata is ignored and successful bodies still require schema validation', async () => {
  const originalFetch = globalThis.fetch;
  let observations = 0;
  try {
    globalThis.fetch = async () =>
      reply({ error: 'Sign in first.' }, 401, {
        [activityKindHeader]: 'vocabulary',
        [activityStatusHeader]: 'completed',
      });
    await assert.rejects(
      send('/test', z.object({ saved: z.boolean() }), undefined, () => {
        observations += 1;
      }),
      /Sign in first/,
    );
    assert.equal(observations, 0);
    globalThis.fetch = async () =>
      reply({ unexpected: true }, 200, { [activityKindHeader]: 'vocabulary' });
    await assert.rejects(
      send('/test', z.object({ saved: z.boolean() }), undefined, () => {
        observations += 1;
      }),
      /invalid response/,
    );
    assert.equal(observations, 1);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
