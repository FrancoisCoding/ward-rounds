import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

async function openNavigation(page: Page) {
  if ((page.viewportSize()?.width ?? 1440) < 1024) {
    await page.getByRole('button', { name: 'Toggle navigation', exact: true }).click();
    await expect(page.getByRole('dialog', { name: 'Study navigation' })).toBeVisible();
  }
}

async function expectNoOverflow(page: Page) {
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
    ),
  ).toBe(true);
}

test('the homepage preview explains the product and opens the example workspace', async ({
  page,
}, info) => {
  await page.goto('/design-preview');
  await page.evaluate(() => document.fonts.ready);
  await expect(page.getByRole('heading', { name: /Study your notes/ })).toBeVisible();
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
  await expect(page.getByRole('figure', { name: 'Sample ward product preview' })).toContainText(
    'New breathing difficulty calls for a prompt assessment',
  );
  await expectNoOverflow(page);
  expect(
    (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()).violations.map(
      (violation) => ({
        id: violation.id,
        nodes: violation.nodes.map((node) => ({
          target: node.target,
          summary: node.failureSummary,
        })),
      }),
    ),
  ).toEqual([]);
  await page.screenshot({
    path: 'test-results/design-home-' + info.project.name + '.png',
    fullPage: true,
  });
  await page.getByRole('link', { name: 'Explore the workspace preview' }).click();
  await expect(
    page.getByRole('heading', { name: 'Your study overview', exact: true }),
  ).toBeVisible();
});

test('workspace navigation preserves empty-set context and works with keyboard and touch', async ({
  page,
}, info) => {
  await page.goto('/design-preview?screen=workspace');
  await page.evaluate(() => document.fonts.ready);
  await expect(
    page.getByRole('heading', { name: 'Your study overview', exact: true }),
  ).toBeVisible();
  await expectNoOverflow(page);
  expect(
    (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()).violations.map(
      (violation) => ({
        id: violation.id,
        nodes: violation.nodes.map((node) => ({
          target: node.target,
          summary: node.failureSummary,
        })),
      }),
    ),
  ).toEqual([]);
  await page.screenshot({
    path: 'test-results/design-workspace-' + info.project.name + '.png',
    fullPage: true,
  });
  if ((page.viewportSize()?.width ?? 1440) >= 1024) {
    await page.getByRole('button', { name: 'Toggle navigation', exact: true }).click();
    const target = await page.getByRole('link', { name: 'Materials', exact: true }).boundingBox();
    expect(target?.width).toBeGreaterThanOrEqual(44);
    expect(target?.height).toBeGreaterThanOrEqual(44);
    await expectNoOverflow(page);
    await page.getByRole('button', { name: 'Toggle navigation', exact: true }).click();
  }
  const task = page.getByRole('button', { name: /Respiratory care quiz Processing/ });
  await task.click();
  await expect(
    page.getByText('No quiz is being generated in this preview.', { exact: true }),
  ).toBeVisible();
  await openNavigation(page);
  await page
    .getByRole('navigation', { name: 'Workspace navigation' })
    .getByRole('link', { name: 'Materials', exact: true })
    .click();
  await expect(page.getByRole('heading', { name: 'Materials', exact: true })).toBeVisible();
  await page.getByLabel('Select preview files').setInputFiles({
    name: 'sample-notes.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('Example notes'),
  });
  await expect(page.getByRole('status')).toContainText('Selected locally: sample-notes.txt');
  await openNavigation(page);
  await page.getByRole('combobox', { name: 'Example study set' }).click();
  await page.getByRole('option', { name: 'Empty workspace', exact: true }).click();
  if ((page.viewportSize()?.width ?? 1440) < 1024)
    await page.getByRole('button', { name: 'Close navigation' }).click();
  await expect(page.getByRole('heading', { name: 'Room for your first study set.' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Room for your first study set.' })).toBeVisible();
  await openNavigation(page);
  await page
    .getByRole('navigation', { name: 'Workspace navigation' })
    .getByRole('link', { name: 'Progress', exact: true })
    .click();
  await expect(page).toHaveURL(/section=progress&set=empty/);
  await page.goBack();
  await expect(page).toHaveURL(/section=materials&set=empty/);
  await expectNoOverflow(page);
});

test('example insights keep score units separate and stop number motion immediately', async ({
  page,
}) => {
  await page.addInitScript(() => localStorage.setItem('ward-rounds-motion-v1', 'full'));
  await page.goto('/design-preview?screen=workspace&section=progress');
  await page.evaluate(() => document.fonts.ready);
  const insights = page.getByRole('region', { name: 'Practice history' });
  await insights.getByRole('button', { name: 'Game points', exact: true }).click();
  await expect(insights.getByText('Latest score', { exact: true })).toBeVisible();
  await insights.getByRole('button', { name: 'View example values' }).click();
  await expect(insights.getByRole('table')).toContainText('430');
  await insights.getByRole('tab', { name: '7d', exact: true }).click();
  await expect(insights.getByRole('row')).toHaveCount(3);
  await insights.getByRole('tab', { name: '90d', exact: true }).click();
  await expect(insights.getByRole('row')).toHaveCount(7);
  const motion = page.getByRole('group', { name: 'Motion settings' });
  await motion.getByRole('button', { name: 'Motion: full', exact: true }).click();
  await motion.getByRole('radio', { name: 'Motion off', exact: true }).check();
  await expect
    .poll(() =>
      insights.evaluate(
        (element) =>
          Array.from(element.querySelectorAll('number-flow-react')).flatMap((number) =>
            Array.from(number.shadowRoot?.querySelectorAll('*') ?? [])
              .flatMap((part) => part.getAnimations())
              .filter((animation) => animation.playState === 'running'),
          ).length,
      ),
    )
    .toBe(0);
  await motion.getByRole('button', { name: 'Motion: off', exact: true }).click();
  await expectNoOverflow(page);
  expect(
    (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()).violations.map(
      (violation) => ({
        id: violation.id,
        nodes: violation.nodes.map((node) => ({
          target: node.target,
          summary: node.failureSummary,
        })),
      }),
    ),
  ).toEqual([]);
});
