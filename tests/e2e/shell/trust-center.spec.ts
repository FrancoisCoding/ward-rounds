import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test('the shared footer opens distinct policies with correct support details and metadata', async ({
  page,
}) => {
  await page.goto('/');
  const footer = page.getByRole('contentinfo');
  await expect(footer).toContainText('© ' + new Date().getFullYear() + ' FrancoisCoding');
  const titles = new Set<string>();
  for (const [slug, title] of [
    ['privacy', 'Privacy Policy'],
    ['terms', 'Terms and Conditions'],
    ['cookies', 'Cookies and Device Storage'],
    ['contact', 'Contact Us'],
    ['acceptable-use', 'Acceptable Use'],
    ['accessibility', 'Inclusion and Accessibility'],
  ]) {
    await footer.getByRole('link', { name: title, exact: true }).click();
    await expect(page).toHaveURL('/trust/' + slug);
    await expect(page.getByRole('heading', { name: title, level: 1 })).toBeVisible();
    await expect(page).toHaveTitle(title + ' | Ward Rounds');
    titles.add(await page.title());
    await expect(page.locator('meta[name="description"]')).toHaveCount(1);
    await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', /\S/);
    await expect(page.locator('link[rel="canonical"]')).toHaveCount(1);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      'href',
      new RegExp('/trust/' + slug + '$'),
    );
    await expect(
      page.getByRole('main').getByRole('link', { name: 'francoiscoding@yahoo.com', exact: true }),
    ).toHaveAttribute('href', 'mailto:francoiscoding@yahoo.com');
  }
  expect(titles.size).toBe(6);
  await page.goto('/trust/not-a-policy');
  await expect(page.getByRole('heading', { name: 'Page not found', level: 1 })).toBeVisible();
  await expect(page.locator('meta[name="robots"]').first()).toHaveAttribute('content', /noindex/);
});

test('the Trust Center has keyboard navigation, readable phone layout, and accessible resources', async ({
  page,
}, testInfo) => {
  await page.goto('/sample');
  await page
    .getByRole('contentinfo', { name: 'Quiz support' })
    .getByRole('link', { name: 'Help & policies', exact: true })
    .focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL('/trust');
  await expect(page).toHaveTitle('Trust Center | Ward Rounds');
  const resources = page.getByRole('navigation', { name: 'Trust Center resources' });
  await expect(resources.getByRole('link')).toHaveCount(6);
  const privacy = resources.getByRole('link', { name: 'Privacy Policy', exact: true });
  await privacy.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Privacy Policy', level: 1 })).toBeVisible();
  await page.getByRole('main').getByRole('link', { name: 'Trust Center', exact: true }).click();
  await page.setViewportSize({ width: 320, height: 800 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
    ),
  ).toBe(true);
  const footerLink = page
    .getByRole('contentinfo')
    .getByRole('link', { name: 'Contact Us', exact: true });
  expect((await footerLink.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  expect(
    (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze())
      .violations,
  ).toEqual([]);
  await page.screenshot({
    path: 'test-results/trust-center-' + testInfo.project.name + '.png',
    fullPage: true,
  });
});
