import { expectUnavailablePage } from '../../support/not-found-response';
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { strToU8, zipSync } from 'fflate';
import { randomUUID } from 'node:crypto';
import { sampleQuestions } from '../../../app/sample/questions';
import { quizPublicationActionSchema } from '../../../lib/quiz-publication';
import { ownerQuizSchema } from '../../../lib/quiz-detail';
import { applyQuestionEdit, saveQuizQuestionSchema } from '../../../lib/quiz-question-edit';

test('the study library requires sign-in', async ({ page, request }) => {
  const response = await request.get('/api/study-sets');
  expect(response.status()).toBe(401);
  await page.goto('/study');
  await expect(page.getByRole('heading', { name: 'Sign in to Ward Rounds' })).toBeVisible();

  const accessibility = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(accessibility.violations).toEqual([]);
});

test('rejects invalid library responses and recovers on reload', async ({ page }) => {
  const session = await page.request.post('/api/session', {
    data: { email: `student-${randomUUID()}@example.test`, password: 'student-test-password' },
  });
  expect(session.ok()).toBe(true);

  const created = await page.request.post('/api/study-sets', {
    data: { title: 'Recovered library' },
  });
  expect(created.ok()).toBe(true);

  const library = '**/api/study-sets';
  const message = 'The server returned an invalid response. Please try again.';
  await page.route(library, route => route.fulfill({
    status: 200, contentType: 'application/json', body: '{',
  }));
  await page.goto('/study');
  await expect(page.getByRole('alert').filter({ hasText: message })).toBeVisible();

  await page.unroute(library);
  await page.route(library, route => route.fulfill({
    json: [{ id: 10, title: 'Invalid title', created_at: '2026-12-01T00:00:00Z' }],
  }));
  await page.reload();
  await expect(page.getByRole('alert').filter({ hasText: message })).toBeVisible();
  await expect(page.getByText('Invalid title')).toHaveCount(0);

  await page.unroute(library);
  await page.reload();
  await expect(page.getByRole('alert').filter({ hasText: message })).toHaveCount(0);
  await expect(page.getByText('Recovered library').first()).toBeVisible();
});

test('cancels a queued quiz, then confirms deletion from history', async ({ page }) => {
  const session = await page.request.post('/api/session', {
    data: { email: `student-${randomUUID()}@example.test`, password: 'student-test-password' },
  });
  expect(session.status()).toBe(200);
  const created = await page.request.post('/api/study-sets', {
    data: { title: 'Manage generation exam' },
  });
  const { id } = await created.json();
  const added = await page.request.post(`/api/study-sets/${id}`, {
    multipart: { title: 'Lecture notes', text: 'Compare findings with baseline.' },
  });
  expect(added.status()).toBe(201);
  await page.goto('/study?view=quizzes');
  const generate = page.getByRole('button', { name: /^Generate (easy|medium|hard) quiz$/ });
  const recovery = page.waitForRequest(request => request.method() === 'PATCH'
    && request.url().endsWith(`/api/study-sets/${id}/quizzes`)
    && request.postDataJSON().action === 'resume');
  await generate.click();
  await recovery;
  const actions = page.getByRole('button', { name: 'Quiz actions for easy quiz' });
  await actions.click();
  await page.getByRole('menuitem', { name: 'Cancel generation', exact: true }).click();
  await expect(page.getByText('Easy · Cancelled')).toBeVisible();
  const notifications = page.getByRole('region', { name: /Notifications/ });
  await expect(notifications.getByText('Quiz generation cancelled.')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Build a practice quiz' })).toBeFocused();
  const deleteQuiz = page.getByRole('menuitem', { name: 'Delete quiz', exact: true });
  const confirmDelete = page.getByRole('alertdialog', { name: 'Delete quiz?' });
  await actions.click();
  await deleteQuiz.click();
  await expect(confirmDelete.getByRole('button', { name: 'Keep quiz' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(confirmDelete).toBeHidden();
  await expect(actions).toBeFocused();
  const endpoint = `**/api/study-sets/${id}/quizzes`;
  await page.route(endpoint, async route => {
    if (route.request().method() === 'PATCH' && route.request().postDataJSON().action === 'delete') {
      await route.fulfill({ status: 503, json: { error: 'Could not update this quiz.' } });
    } else {
      await route.continue();
    }
  });
  await actions.click();
  await deleteQuiz.click();
  await confirmDelete.getByRole('button', { name: 'Delete quiz' }).click();
  await expect(notifications.getByText('Could not update this quiz.')).toBeVisible();
  await expect(actions).toBeEnabled();
  await page.unroute(endpoint);
  await actions.click();
  await deleteQuiz.click();
  await confirmDelete.getByRole('button', { name: 'Delete quiz' }).click();
  await expect(notifications.getByText('Quiz deleted.')).toBeVisible();
  await expect(actions).toHaveCount(0);
  await page.reload();
  await expect(generate).toBeEnabled();
  await expect(page.getByRole('list', { name: 'Quiz history' })).toHaveCount(0);
});

test('rejects cross-origin sign-in posts', async ({ request }) => {
  const response = await request.post('/api/session', {
    headers: { Origin: 'https://example.invalid' },
    data: { email: 'student@example.invalid', password: 'example-password' },
  });
  expect(response.status()).toBe(403);
});

test('retries a failed quiz from history using the same job', async ({ page }) => {
  const session = await page.request.post('/api/session', {
    data: { email: `student-${randomUUID()}@example.test`, password: 'student-test-password' },
  });
  expect(session.status()).toBe(200);
  const created = await page.request.post('/api/study-sets', {
    data: { title: 'Retry generation exam' },
  });
  const { id } = await created.json();
  const added = await page.request.post(`/api/study-sets/${id}`, {
    multipart: { title: 'Lecture notes', text: 'Compare findings with baseline.' },
  });
  expect(added.status()).toBe(201);
  const endpoint = `/api/study-sets/${id}/quizzes`;
  const started = await page.request.post(endpoint, { data: {
    requestId: randomUUID(), difficulty: 'medium',
  } });
  expect(started.status()).toBe(202);
  const quiz = await started.json();
  await page.goto('/study?view=quizzes');
  await expect(page.getByText('Medium · Generation failed')).toBeVisible();
  const response = page.waitForResponse(result => result.url().endsWith(endpoint)
    && result.request().method() === 'PATCH');
  await page.getByRole('button', { name: 'Quiz actions for medium quiz' }).click();
  await page.getByRole('menuitem', { name: 'Retry generation', exact: true }).click();
  const retried = await response;
  expect(retried.status()).toBe(202);
  expect(await retried.json()).toEqual(quiz);
  await expect(page.getByRole('region', { name: /Notifications/ }).getByText('Retry queued.'))
    .toBeVisible();
  await expect(page.getByText('Medium · Ready')).toBeVisible();
});

test('requires authentication before accepting private uploads', async ({ request }) => {
  const response = await request.post('/api/study-sets/00000000-0000-4000-8000-000000000000', {
    multipart: { title: 'Lecture notes', text: 'Course objectives' },
  });
  expect(response.status()).toBe(401);
});

test('creates a study set and persists source selection and replacement', async ({ page }) => {
  await page.goto('/study');
  await page.getByLabel('Email').fill(`student-${randomUUID()}@example.test`);
  await page.getByLabel('Password').fill('student-test-password');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByLabel('New study set name')).toBeFocused();
  expect((await page.context().cookies()).some(cookie =>
    cookie.name.includes('auth-token') && cookie.httpOnly,
  )).toBe(true);

  await page.getByLabel('New study set name').fill('Exam one');
  await page.getByRole('button', { name: 'Create study set' }).click();
  await page.getByRole('radio', { name: 'Paste notes' }).check();
  await page.getByLabel('Source title').fill('Lecture objectives');
  await page.getByLabel('Notes or learning objectives').fill('Explain priorities and cues.');
  await page.getByRole('button', { name: 'Add source', exact: true }).click();
  const notifications = page.getByRole('region', { name: /Notifications/ });
  await expect(notifications.getByText('Source added.')).toBeVisible();
  const source = page.getByRole('checkbox', { name: 'Lecture objectives', exact: true });
  await expect(source).toBeChecked();
  const savedSelection = page.waitForResponse(response => response.request().method() === 'PATCH');
  await source.click();
  expect((await savedSelection).ok()).toBe(true);
  await expect(page.getByText('0 selected for quiz generation')).toBeVisible();
  await page.reload();
  await expect(source).not.toBeChecked();

  await page.getByRole('button', { name: 'Replace source Lecture objectives' }).click();
  await expect(page.getByRole('heading', { name: 'Replace source' })).toBeFocused();
  await page.getByLabel('Source title').fill('Revised objectives');
  await page.getByLabel('Notes or learning objectives').fill('Recognize changes from baseline.');
  await page.getByRole('button', { name: 'Save replacement' }).click();
  await expect(notifications.getByText('Source replaced.')).toBeVisible();
  await expect(page.getByRole('checkbox', { name: 'Revised objectives' })).toBeChecked();
  await expect(source).not.toBeChecked();
  await page.getByText('1 source section', { exact: true }).last().click();
  await page.getByRole('link', { name: 'Open source' }).click();
  await expect(page.getByRole('heading', { name: 'Revised objectives' })).toBeVisible();
  await expect(page.getByText('Recognize changes from baseline.', { exact: true })).toBeVisible();
});

function samplePdf() {
  const stream = 'BT /F1 14 Tf 72 700 Td (Lecture objectives) Tj ET';
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R '
      + '/Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  let pdf = '%PDF-1.4\n';
  const offsets = objects.map((object, index) => {
    const offset = pdf.length;
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
    return offset;
  });
  const xref = pdf.length;
  pdf += `xref\n0 6\n0000000000 65535 f \n`;
  pdf += offsets.map(value => `${String(value).padStart(10, '0')} 00000 n \n`).join('');
  pdf += `trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(pdf, 'ascii');
}

test('extracts addressable sections from PDF and PPTX uploads', async ({ request }) => {
  const session = await request.post('/api/session', {
    data: { email: `student-${randomUUID()}@example.test`, password: 'student-test-password' },
  });
  expect(session.status()).toBe(200);
  const created = await request.post('/api/study-sets', { data: { title: 'Document exam' } });
  expect(created.status()).toBe(201);
  const { id } = await created.json();
  const endpoint = `/api/study-sets/${id}`;

  const presentation = zipSync({
    'ppt/presentation.xml': strToU8(
      '<deck:presentation xmlns:deck="urn:presentation" xmlns:links="urn:relationships">'
      + '<deck:sldIdLst><deck:sldId id="256" links:id="rId1"/></deck:sldIdLst>'
      + '</deck:presentation>',
    ),
    'ppt/_rels/presentation.xml.rels': strToU8(
      '<Relationships><Relationship Id="rId1" Target="/ppt/slides/slide1.xml"/></Relationships>',
    ),
    'ppt/slides/slide1.xml': strToU8(
      '<deck:sld xmlns:deck="urn:presentation" xmlns:drawing="urn:drawing">'
      + '<drawing:t>Slide &#x2265; 1</drawing:t></deck:sld>',
    ),
  });
  for (const [name, mimeType, buffer] of [
    ['Reading.pdf', 'application/pdf', samplePdf()],
    ['Lecture.pptx', 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      Buffer.from(presentation)],
  ] as const) {
    const response = await request.post(endpoint, { multipart: { file: { name, mimeType, buffer } } });
    expect(response.status(), JSON.stringify(await response.json())).toBe(201);
  }

  const response = await request.get(endpoint);
  expect(response.status()).toBe(200);
  const detail = await response.json();
  expect(detail.study_sources).toMatchObject([
    { title: 'Reading.pdf', study_source_sections: [{ label: 'Page 1', status: 'ready' }] },
    { title: 'Lecture.pptx', study_source_sections: [{ label: 'Slide 1', status: 'ready' }] },
  ]);
});

test('resumes a queued quiz after reload and opens its source citations', async ({ page }) => {
  const session = await page.request.post('/api/session', {
    data: { email: `student-${randomUUID()}@example.test`, password: 'student-test-password' },
  });
  expect(session.status()).toBe(200);
  const created = await page.request.post('/api/study-sets', { data: { title: 'Quiz exam' } });
  const { id } = await created.json();
  const added = await page.request.post(`/api/study-sets/${id}`, {
    multipart: { title: 'Lecture objectives', text: 'Compare findings with baseline.' },
  });
  expect(added.status()).toBe(201);

  await page.goto('/study?view=quizzes');
  await page.getByRole('radio', { name: 'Medium' }).check();
  const queueGate = Promise.withResolvers<void>();
  await page.route(`**/api/study-sets/${id}/quizzes`, async route => {
    if (route.request().method() === 'POST') await queueGate.promise;
    await route.continue();
  });
  await page.getByRole('button', { name: /^Generate (easy|medium|hard) quiz$/ }).click();
  try {
    await expect(page.getByRole('status').filter({ hasText: 'Generating your quiz' }).locator('svg'))
      .toBeVisible();
  } finally {
    queueGate.resolve();
  }
  await expect(page.getByText('Medium · Queued')).toBeVisible();
  await expect(page.getByRole('status').filter({ hasText: 'Quiz queued' }).locator('svg'))
    .toBeVisible();
  await page.reload();
  await page.getByRole('link', { name: 'Open quiz' }).click();
  await expect(page.getByRole('heading', { name: 'Clinical cues practice' })).toBeFocused();
  await expect(page.getByRole('status').filter({ hasText: /Generating your quiz|Quiz queued/ }))
    .toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Objective coverage' })).toBeVisible();
  await page.getByText('What signals a change from baseline?', { exact: true }).click();
  const citation = page.getByRole('link', { name: 'Lecture objectives · Notes' });
  await expect(citation).toBeVisible();
  const originalHref = await citation.getAttribute('href');
  await page.getByRole('link', { name: 'Back to study set' }).click();
  const rename = page.getByRole('button', { name: 'Rename source Lecture objectives' });
  await rename.click();
  const title = page.getByRole('textbox', { name: 'Source title', exact: true });
  await expect(title).toBeFocused();
  await expect(title).toHaveValue('Lecture objectives');
  await title.fill('Unsaved title');
  await page.keyboard.press('Escape');
  await expect(rename).toBeFocused();
  await expect(page.getByRole('checkbox', { name: 'Lecture objectives' })).toBeChecked();

  await rename.click();
  await title.fill('   ');
  await page.getByRole('button', { name: 'Save title' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'between 1 and 200 characters' }))
    .toBeVisible();
  await expect(title).toBeFocused();

  const setEndpoint = `**/api/study-sets/${id}`;
  await page.route(setEndpoint, route => route.request().method() === 'PATCH'
    ? route.fulfill({ status: 503, json: { error: 'Could not save the title. Try again.' } })
    : route.continue());
  await title.fill('  Week one objectives  ');
  await page.getByRole('button', { name: 'Save title' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'Could not save the title.' }))
    .toBeVisible();
  await expect(title).toHaveValue('  Week one objectives  ');
  await page.unroute(setEndpoint);
  await page.getByRole('button', { name: 'Save title' }).click();

  await expect(page.getByRole('button', { name: 'Rename source Week one objectives' }))
    .toBeFocused();
  await expect(page.getByRole('checkbox', { name: 'Week one objectives' })).toBeChecked();
  await expect(page.getByRole('region', { name: /Notifications/ }).getByText('Source renamed.'))
    .toBeVisible();
  await page.getByRole('link', { name: 'Build a quiz', exact: true }).click();
  await page.getByRole('link', { name: 'Open quiz' }).click();
  await page.getByText('What signals a change from baseline?', { exact: true }).click();
  const renamedCitation = page.getByRole('link', { name: 'Week one objectives · Notes' });
  expect(await renamedCitation.getAttribute('href')).toBe(originalHref);
  const accessibility = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(accessibility.violations).toEqual([]);
  await renamedCitation.click();
  await expect(page.getByRole('heading', { name: 'Week one objectives' })).toBeVisible();
  await expect(page.getByText('Compare findings with baseline.', { exact: true })).toBeVisible();
});

test('edits quiz details on a private page and preserves the draft after a stale save',
  async ({ page, request }) => {
    async function expectPrivateRobots() {
      await expect.poll(() => page.locator('meta[name="robots"]').evaluateAll(elements =>
        elements.length > 0 && elements.every(element =>
          /noindex/.test(element.getAttribute('content') ?? '')))).toBe(true);
    }
    const signedIn = await page.request.post('/api/session', { data: {
      email: `owner-${randomUUID()}@example.test`, password: 'student-test-password',
    } });
    expect(signedIn.ok()).toBe(true);
    const set = await page.request.post('/api/study-sets', { data: { title: 'Editable quizzes' } });
    const { id: setId } = await set.json();
    const note = await page.request.post(`/api/study-sets/${setId}`, {
      multipart: { title: 'Lecture objectives', text: 'Compare findings with baseline.' },
    });
    expect(note.ok()).toBe(true);
    await page.goto(`/study?view=quizzes&setId=${setId}`);
    await page.getByRole('button', { name: /^Generate (easy|medium|hard) quiz$/ }).click();
    await page.getByRole('link', { name: 'Open quiz' }).click();
    await expect(page).toHaveURL(/\/study\/sets\/.+\/quizzes\/.+/);
    await expect(page).toHaveTitle('Quiz details | Ward Rounds');
    await expectPrivateRobots();
    await expect(page.getByRole('heading', { name: 'Clinical cues practice', exact: true }))
      .toBeFocused();

    const quizId = new URL(page.url()).pathname.split('/').at(-1);
    const endpoint = `/api/study-sets/${setId}/quizzes/${quizId}`;
    expect((await request.get(endpoint)).status()).toBe(401);
    const other = await request.post('/api/session', { data: {
      email: `other-${randomUUID()}@example.test`, password: 'student-test-password',
    } });
    expect(other.ok()).toBe(true);
    const metadata = { title: 'Update from another tab', description: '', topic: '', tags: [] };
    expect((await request.get(endpoint)).status()).toBe(404);
    expect((await request.patch(endpoint, { data: { ...metadata, revision: 0 } })).status())
      .toBe(404);

    const edit = page.getByRole('button', { name: 'Edit quiz details' });
    await edit.click();
    const title = page.getByRole('textbox', { name: 'Quiz title' });
    await expect(title).toBeFocused();
    await title.fill('Assessment practice');
    await page.getByRole('textbox', { name: 'Description' }).fill('Practice comparing findings.');
    await page.getByRole('textbox', { name: 'Topic' }).fill('Clinical assessment');
    await page.getByRole('textbox', { name: 'Tags' }).fill('baseline, assessment');
    const otherTab = await page.request.patch(endpoint, { data: { ...metadata, revision: 0 } });
    expect(otherTab.ok()).toBe(true);

    const save = page.getByRole('button', { name: 'Save quiz details' });
    await save.click();
    const staleSaveAlert = page.getByRole('alert').filter({ hasText: 'This quiz changed' });
    await expect(staleSaveAlert).toBeVisible();
    await expect(title).toHaveValue('Assessment practice');
    await page.getByRole('button', { name: 'Load latest revision' }).click();
    await expect(page.getByRole('heading', { name: 'Update from another tab' })).toBeVisible();
    await expect(title).toHaveValue('Assessment practice');
    await save.click();
    await expect(page.getByRole('heading', { name: 'Assessment practice' })).toBeVisible();
    await expect(edit).toBeFocused();
    await page.reload();
    await expect(page.getByText('Revision 3', { exact: true })).toBeVisible();
    await expect(page.getByText('Practice comparing findings.')).toBeVisible();
    await expect(page.getByRole('list', { name: 'Quiz tags' })).toContainText('baseline');
    await edit.click();
    await page.getByRole('textbox', { name: 'Author', exact: true }).fill('Student author');
    await page.getByRole('textbox', { name: 'Description' }).fill('Updated quiz description.');
    await save.click();
    await expect(page.getByText('By Student author', { exact: true })).toBeVisible();
    await page.reload();
    await expect(page.getByText('Revision 3', { exact: true })).toBeVisible();
    await expect(page.getByText('Updated quiz description.', { exact: true })).toBeVisible();

    const previewLink = page.getByRole('link', { name: 'Preview for publication' });
    const publication = await previewLink.getAttribute('href');
    expect(publication).toBeTruthy();
    const inaccessible = await request.get(publication ?? '');
    expect([200, 307, 404]).toContain(inaccessible.status());
    const privatePage = await inaccessible.text();
    expect(privatePage).not.toContain('Assessment practice');
    expect(privatePage).toMatch(/Sign in to Ward Rounds|NEXT_REDIRECT|Page not found/);
    await previewLink.click();
    await expect(page).toHaveTitle('Publication preview | Ward Rounds');
    await expectPrivateRobots();
    await expect(page.getByRole('heading', { name: 'Assessment practice' })).toBeVisible();
    await page.getByText('What signals a change from baseline?', { exact: true }).click();
    await expect(page.getByText('A new symptom', { exact: false })).toContainText('Correct');
    await expect(page.getByText('Lecture objectives')).toHaveCount(0);
    await page.getByRole('link', { name: 'Edit saved quiz' }).click();
    await expect(page.getByRole('button', { name: 'Edit quiz details' })).toBeVisible();
  });

test('reviews, publishes, updates, and withdraws a quiz from its public page',
  async ({ page, request }) => {
    const signedIn = await page.request.post('/api/session', { data: {
      email: `publisher-${randomUUID()}@example.test`, password: 'student-test-password',
    } });
    expect(signedIn.ok()).toBe(true);
    const set = await page.request.post('/api/study-sets', { data: { title: 'Quiz to publish' } });
    const { id: setId } = await set.json();
    const note = await page.request.post(`/api/study-sets/${setId}`, {
      multipart: { title: 'Private lecture', text: 'Compare findings with baseline.' },
    });
    expect(note.ok()).toBe(true);
    await page.goto(`/study?view=quizzes&setId=${setId}`);
    await page.getByRole('button', { name: /^Generate (easy|medium|hard) quiz$/ }).click();
    await page.getByRole('link', { name: 'Open quiz' }).click();
    await page.getByRole('link', { name: 'Preview for publication' }).click();
    await expect(page.getByRole('heading', { name: 'Publication preview' })).toBeVisible();

    const quizId = new URL(page.url()).pathname.split('/').at(-2);
    const privateApi = `/api/study-sets/${setId}/quizzes/${quizId}`;
    const publicationApi = privateApi + '/publication';
    const publicUrl = `/quizzes/${quizId}`;
    const slug = page.url();
    await expectUnavailablePage(await request.get(publicUrl));
    expect((await request.patch(publicationApi, { data: {} })).status()).toBe(401);
    const missingChecks = await page.request.patch(publicationApi, { data: {
      action: 'publish', publicationId: null, revision: 0, displayName: 'Nursing club',
    } });
    expect(missingChecks.status()).toBe(400);

    let publicationId = 0;
    let expectedId: number | null = null;
    await page.route('**' + publicationApi, async route => {
      const payload = quizPublicationActionSchema.parse(route.request().postDataJSON());
      expect(payload.publicationId).toBe(expectedId);
      const saved = ownerQuizSchema.parse(await (await page.request.get(privateApi)).json());
      let publication = null;
      if (payload.action === 'publish') {
        expect(payload.revision).toBe(saved.revision);
        expectedId = ++publicationId;
        publication = {
          status: { id: expectedId, privateRevision: saved.revision, displayName: payload.displayName },
          listing: { title: saved.quiz.title, description: saved.quiz.description ?? '',
            topic: saved.quiz.topic ?? '', tags: saved.quiz.tags ?? [],
            questionCount: saved.quiz.questions.length, difficulty: saved.difficulty,
            displayName: payload.displayName },
        };
      } else {
        expectedId = null;
      }
      const seed = await request.put('http://127.0.0.1:3139/test/publication', {
        data: { quizId, publication },
      });
      expect(seed.ok()).toBe(true);
      await route.fulfill({ json: { publication: publication?.status ?? null } });
    });

    async function approve() {
      await page.getByRole('checkbox', { name: /permission to share/ }).check();
      await page.getByRole('checkbox', { name: /identify a patient/ }).check();
    }

    const publish = page.getByRole('button', { name: 'Publish quiz' });
    await expect(publish).toBeDisabled();
    await page.getByRole('textbox', { name: 'Public display name' }).fill('Nursing club');
    await expect(publish).toBeDisabled();
    await approve();
    await publish.click();
    const publicLink = page.getByRole('link', { name: 'Open public page' });
    await expect(publicLink).toHaveAttribute('href', publicUrl);
    const visitor = await request.get(publicUrl);
    expect(visitor.status()).toBe(200);
    expect(visitor.headers()['cache-control']).toContain('no-store');
    const html = await visitor.text();
    expect(html).toContain('Nursing club');
    expect(html).toContain('noindex');
    expect(html).not.toContain('Compare the finding with the previous assessment.');
    expect(html).not.toContain('Private lecture');
    expect((await request.get(privateApi)).status()).toBe(401);

    const edit = await page.request.patch(privateApi, { data: {
      title: 'Revised public title', description: '', topic: '', tags: [], revision: 0,
    } });
    expect(edit.ok()).toBe(true);
    expect(await (await request.get(publicUrl)).text()).not.toContain('Revised public title');
    await page.goto(slug);
    await expect(page.getByRole('main').getByText('Revision 1 is currently public.')).toBeVisible();
    await approve();
    await page.getByRole('button', { name: 'Publish update' }).click();
    await expect(page.getByRole('main').getByText('Revision 1 is currently public.')).toHaveCount(0);
    expect(await (await request.get(publicUrl)).text()).toContain('Revised public title');

    await page.getByRole('button', { name: 'Make private' }).click();
    await expect(publicLink).toHaveCount(0);
    await expectUnavailablePage(await request.get(publicUrl));
    expect((await page.request.get(privateApi)).ok()).toBe(true);
  });

test('edits bow-tie answers and recovers the draft after a stale save', async ({ page, request }) => {
  const signedIn = await page.request.post('/api/session', { data: {
    email: `editor-${randomUUID()}@example.test`, password: 'student-test-password',
  } });
  expect(signedIn.ok()).toBe(true);
  const set = await page.request.post('/api/study-sets', { data: { title: 'Question editor' } });
  const { id: setId } = await set.json();
  const note = await page.request.post(`/api/study-sets/${setId}`, {
    multipart: { title: 'Lecture notes', text: 'Compare findings with baseline.' },
  });
  expect(note.ok()).toBe(true);
  await page.goto(`/study?view=quizzes&setId=${setId}`);
  await page.getByRole('button', { name: /^Generate (easy|medium|hard) quiz$/ }).click();
  await page.getByRole('link', { name: 'Open quiz' }).click();
  await expect(page.getByRole('heading', { name: 'Clinical cues practice' })).toBeVisible();

  const quizId = new URL(page.url()).pathname.split('/').at(-1);
  const endpoint = `/api/study-sets/${setId}/quizzes/${quizId}`;
  const bowTie = sampleQuestions[3];
  const saveUrl = endpoint + '/questions/' + bowTie.id;
  expect((await request.patch(saveUrl, { data: {} })).status()).toBe(401);
  expect((await page.request.patch(saveUrl, { data: {} })).status()).toBe(400);
  expect((await page.request.patch(saveUrl, {
    headers: { origin: 'https://example.test' }, data: {},
  })).status()).toBe(403);

  const original = ownerQuizSchema.parse(await (await page.request.get(endpoint)).json());
  let saved = { ...original, quiz: { ...original.quiz, formatVersion: 2 as const,
    questions: sampleQuestions } };
  await page.route('**' + endpoint, route => route.fulfill({ json: saved }));
  await page.route('**' + saveUrl, async route => {
    const input = saveQuizQuestionSchema.parse(route.request().postDataJSON());
    if (input.revision !== saved.revision) {
      return route.fulfill({ status: 409, json: { error: 'This quiz changed in another tab.' } });
    }
    const current = saved.quiz.questions.find(question => question.id === bowTie.id);
    const question = current && applyQuestionEdit(current, input.question);
    if (!question) return route.fulfill({ status: 400, json: { error: 'Invalid answer key.' } });
    saved = { ...saved, revision: saved.revision + 1, quiz: { ...saved.quiz,
      questions: saved.quiz.questions.map(item => item.id === question.id ? question : item),
    } };
    await route.fulfill({ json: { revision: saved.revision, question } });
  });
  await page.reload();

  await page.getByText(bowTie.prompt, { exact: true }).click();
  const edit = page.getByRole('button', { name: 'Edit question', exact: true });
  await edit.click();
  const editor = page.getByRole('form', { name: 'Edit question' });
  await expect(editor.getByRole('textbox', { name: 'Question prompt' })).toBeFocused();
  await editor.getByRole('textbox', { name: 'Nurse notes' }).fill('Updated practice notes.');
  await editor.getByRole('radio', { name: 'Correct option 2' }).check();
  const interventions = editor.getByRole('group', { name: 'Interventions', exact: true });
  await interventions.getByRole('checkbox', { name: 'Correct option 2' }).uncheck();
  const save = editor.getByRole('button', { name: 'Save question' });
  await save.click();
  await expect(editor.getByRole('alert')).toHaveText(
    'Check the required number of correct answers in each group.',
  );
  await interventions.getByRole('checkbox', { name: 'Correct option 3' }).check();
  const newerTip = 'A newer saved tip from another tab.';
  saved = { ...saved, revision: 1, quiz: { ...saved.quiz, questions: sampleQuestions.map(item =>
    item.id === bowTie.id ? { ...item, tip: newerTip } : item),
  } };
  await save.click();
  await expect(editor.getByRole('alert')).toContainText('This quiz changed');
  await editor.getByRole('button', { name: 'Load latest question revision' }).click();
  await expect(editor.getByRole('textbox', { name: 'Nurse notes' }))
    .toHaveValue('Updated practice notes.');
  await expect(editor.getByRole('textbox', { name: 'Test-taking tip' })).toHaveValue(newerTip);
  const accessibility = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  expect(accessibility.violations).toEqual([]);
  await save.click();
  await expect(edit).toBeFocused();
  await expect(page.getByText('Revision 3', { exact: true })).toBeVisible();
  await expect(page.getByText('Updated practice notes.', { exact: false })).toBeVisible();
  await expect(page.getByText('Routine fatigue', { exact: false })).toContainText('Correct');
});

test('opens a study plan and saves or clears the optional exam date', async ({ page }) => {
  const session = await page.request.post('/api/session', { data: {
    email: 'test-' + randomUUID() + '@example.test', password: 'student-test-password',
  } });
  expect(session.ok()).toBe(true);
  const created = await page.request.post('/api/study-sets', { data: { title: 'Review exam' } });
  const { id } = await created.json();
  let examDate: string | null = null;
  await page.route('**/api/study-sets/' + id + '/plan**', async route => {
    if (route.request().method() === 'PATCH') {
      examDate = route.request().postDataJSON().examDate;
      return route.fulfill({ json: { examDate } });
    }
    return route.fulfill({ json: {
      title: 'Review exam', examDate,
      topics: [{ label: 'Assessment', practiced: 5, correct: 4 }],
      skills: [{ label: 'Recognize cues', practiced: 5, correct: 4 }],
      tasks: [{ title: 'Practice Assessment', description: 'One missed question.',
        date: examDate ? '2026-12-01' : null, quizId: randomUUID() }],
    } });
  });
  await page.goto('/study');
  await page.getByRole('link', { name: 'Open study plan' }).click();
  await expect(page.getByRole('heading', { name: 'Practice Assessment' })).toBeVisible();
  await expect(page.getByRole('progressbar', { name: 'Assessment accuracy' }))
    .toHaveAttribute('aria-valuenow', '4');
  await page.getByLabel('Exam date (optional)').fill('2026-12-10');
  await page.getByRole('button', { name: 'Save date' }).click();
  await expect(page.getByRole('button', { name: 'Clear date' })).toBeVisible();
  await expect(page.locator('time')).toHaveText('Dec 1');
  await page.getByRole('button', { name: 'Clear date' }).click();
  await expect(page.getByLabel('Exam date (optional)')).toHaveValue('');
  await expect(page.locator('time')).toHaveCount(0);
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
    .analyze();
  expect(results.violations).toEqual([]);
});
