import { expectUnavailablePage } from '../../support/not-found-response';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { studySetSchema } from '../../../lib/study-contract';

async function openNavigation(page: Page) {
  if ((page.viewportSize()?.width ?? 1440) < 1024) {
    await page.getByRole('button', { name: 'Toggle navigation' }).click();
  }
  return page.getByRole('navigation', { name: 'Study navigation', exact: true });
}

test('study destinations preserve the selected course, browser history, and private source context', async ({
  page,
}, info) => {
  const session = await page.request.post('/api/session', {
    data: {
      email: `navigation-${randomUUID()}@example.test`,
      password: 'student-test-password',
    },
  });
  expect(session.ok()).toBe(true);
  const created = await page.request.post('/api/study-sets', { data: { title: 'Cardiac exam' } });
  const course = studySetSchema.parse(await created.json());
  const second = await page.request.post('/api/study-sets', { data: { title: 'Other exam' } });
  expect(second.ok()).toBe(true);
  const added = await page.request.post(`/api/study-sets/${course.id}`, {
    multipart: {
      title: 'Cardiac lecture',
      text: 'Assess a change in breathing before choosing an intervention.',
    },
  });
  expect(added.ok()).toBe(true);
  await page.goto('/study?view=materials&setId=' + course.id);
  await expect(page.getByRole('heading', { name: 'Materials', exact: true })).toBeVisible();
  await expect(page.getByRole('checkbox', { name: 'Cardiac lecture', exact: true })).toBeChecked();
  expect(
    (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag22aa']).analyze())
      .violations,
  ).toEqual([]);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: 'test-results/study-materials-' + info.project.name + '.png',
    fullPage: true,
  });
  await page.getByText('1 source section', { exact: true }).click();
  await page.getByRole('link', { name: 'Open source', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Cardiac lecture', exact: true })).toBeVisible();
  let navigation = await openNavigation(page);
  await expect(navigation.getByRole('link', { name: 'Materials', exact: true })).toHaveAttribute(
    'href',
    '/study?view=materials&setId=' + course.id,
  );
  if ((page.viewportSize()?.width ?? 1440) < 1024) {
    await page.keyboard.press('Escape');
    await expect(page.getByRole('button', { name: 'Toggle navigation' })).toBeFocused();
    navigation = await openNavigation(page);
  } else {
    await page.getByRole('button', { name: 'Toggle navigation' }).click();
    const target = await navigation
      .getByRole('link', { name: 'Materials', exact: true })
      .boundingBox();
    expect(target?.width).toBeGreaterThanOrEqual(44);
    expect(target?.height).toBeGreaterThanOrEqual(44);
    await page.getByRole('button', { name: 'Toggle navigation' }).click();
  }
  await navigation.getByRole('link', { name: 'Materials', exact: true }).click();
  if ((page.viewportSize()?.width ?? 1440) < 1024) await openNavigation(page);
  await page.getByRole('combobox', { name: 'Study set', exact: true }).click();
  await page.getByRole('option', { name: 'Other exam', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Materials', exact: true })).toBeVisible();
  await expect(page.getByRole('checkbox', { name: 'Cardiac lecture', exact: true })).toHaveCount(0);
  await page.goBack();
  await expect(page.getByRole('checkbox', { name: 'Cardiac lecture', exact: true })).toBeChecked();
  navigation = await openNavigation(page);
  await navigation.getByRole('link', { name: 'Quizzes', exact: true }).click();
  await expect(page).toHaveURL(new RegExp('view=quizzes&setId=' + course.id));
  await expect(page.getByRole('button', { name: /^Generate (easy|medium|hard) quiz$/ })).toBeEnabled();
  await expect(page.getByLabel('Source title')).toHaveCount(0);
  await page.goBack();
  await expect(page.getByRole('checkbox', { name: 'Cardiac lecture', exact: true })).toBeVisible();
  navigation = await openNavigation(page);
  await navigation.getByRole('link', { name: 'Overview', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Study library', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Your next steps' })).toBeVisible();
  navigation = await openNavigation(page);
  await navigation.getByRole('link', { name: 'Vocabulary', exact: true }).click();
  await expect(page).toHaveURL(new RegExp('/study/sets/' + course.id + '/activities'));
  navigation = await openNavigation(page);
  await navigation.getByRole('link', { name: 'Discovery', exact: true }).click();
  await expect(page).toHaveURL('/discover?setId=' + course.id);
  await page.getByLabel('Search quizzes').fill('Assessment');
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await expect(page).toHaveURL(new RegExp('setId=' + course.id));
  navigation = await openNavigation(page);
  await navigation.getByRole('link', { name: 'Materials', exact: true }).click();
  await expect(page.getByRole('checkbox', { name: 'Cardiac lecture', exact: true })).toBeChecked();
  const invalid = await page.request.get('/study?setId=invalid');
  await expectUnavailablePage(invalid);
  await page.goto('/study?view=materials&setId=' + randomUUID());
  await expect(page.getByRole('alert').filter({ hasText: 'Study set not found.' })).toBeVisible();
  await expect(page.getByRole('checkbox', { name: 'Cardiac lecture', exact: true })).toHaveCount(0);
  await openNavigation(page);
  await page.getByRole('button', { name: /^Account menu for / }).click();
  await page.getByRole('menuitem', { name: 'Sign out', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Sign in to Ward Rounds' })).toBeVisible();
  await page.getByLabel('Email').fill(`fresh-${randomUUID()}@example.test`);
  await page.getByLabel('Password').fill('student-test-password');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByLabel('New study set name')).toBeVisible();
  await expect(page.getByText('Cardiac exam', { exact: true })).toHaveCount(0);
});
