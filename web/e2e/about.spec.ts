import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

// Reduced motion: axe measures contrast mid-animation otherwise (page fade-in, 300 ms theme transition).
test.use({ reducedMotion: 'reduce' });

const SHOTS = '../.harness/screenshots';
async function expectAxeClean(page: Page) {
  const results = await new AxeBuilder({ page }).analyze();
  const serious = results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  expect(serious, JSON.stringify(serious, null, 2)).toEqual([]);
}

async function setTheme(page: Page, theme: 'light' | 'dark') {
  await page.addInitScript((t) => localStorage.setItem('theme', t), theme);
}

test.describe('About (FR-43)', () => {
  test('main flow: open About from the nav, every section; axe; screenshot', async ({ page }) => {
    await setTheme(page, 'light');
    await page.goto('/');
    await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'About' }).click();
    await expect(page).toHaveURL('/about');
    await expect(page.getByRole('heading', { level: 1, name: 'About Stepwise' })).toBeVisible();

    for (const name of [
      'What Stepwise is',
      'How a problem works',
      'How Stepwise was built',
      'Credits and disclaimer',
      'Licence',
    ]) {
      await expect(page.getByRole('heading', { level: 2, name })).toBeVisible();
    }

    // CR-5: shortcuts and legend moved to the player's help panel; About keeps one pointer line.
    await expect(page.getByRole('table', { name: 'Player keyboard shortcuts' })).toHaveCount(0);
    await expect(page.getByTestId('about-help-pointer')).toContainText('press the ? button');
    const built = page.getByRole('region', { name: 'How Stepwise was built' });
    await expect(built.getByRole('link', { name: /on GitHub/ })).toHaveAttribute(
      'href',
      'https://github.com/azilpelwar/stepwise',
    );
    await expect(built.getByRole('listitem')).toHaveCount(0);
    await expect(page.getByRole('region', { name: 'Credits and disclaimer' })).toContainText(
      'Not affiliated with LeetCode.',
    );
    const footer = page.getByRole('contentinfo');
    await expect(footer).toContainText('More apps by Ankur Zilpelwar: zilpelwar.com');
    await expect(footer.getByRole('link', { name: 'zilpelwar.com' })).toHaveAttribute('href', 'https://zilpelwar.com');

    await expectAxeClean(page);
    await page.screenshot({ path: `${SHOTS}/about.png`, fullPage: true });
  });

  test('dark theme: axe clean; screenshot', async ({ page }) => {
    await setTheme(page, 'dark');
    await page.goto('/about');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect(page.getByRole('heading', { level: 1, name: 'About Stepwise' })).toBeVisible();
    await expectAxeClean(page);
    await page.screenshot({ path: `${SHOTS}/about-dark.png`, fullPage: true });
  });

  test('works without localStorage: every section renders, theme toggles, no error (FR-51)', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.addInitScript(() => {
      const boom = () => {
        throw new DOMException('blocked', 'SecurityError');
      };
      Storage.prototype.getItem = boom;
      Storage.prototype.setItem = boom;
      Storage.prototype.removeItem = boom;
    });
    await page.goto('/about');
    await expect(page.getByRole('heading', { level: 1, name: 'About Stepwise' })).toBeVisible();
    await expect(page.getByRole('heading', { level: 2, name: 'Licence' })).toBeVisible();
    await expect(page.getByTestId('about-help-pointer')).toBeVisible();
    const html = page.locator('html');
    const before = await html.getAttribute('data-theme');
    const after = before === 'dark' ? 'light' : 'dark';
    await page
      .getByRole('navigation', { name: 'Main' })
      .getByRole('button', { name: `Switch to ${after} theme` })
      .click();
    await expect(html).toHaveAttribute('data-theme', after);
    await expect(page.getByRole('alert')).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test('375px: no horizontal page scroll, bottom nav, axe clean; screenshot', async ({ page }) => {
    await setTheme(page, 'light');
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto('/about');
    await expect(page.getByRole('heading', { level: 1, name: 'About Stepwise' })).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'Main mobile' })).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
    await expectAxeClean(page);
    await page.screenshot({ path: `${SHOTS}/about-375.png`, fullPage: true });
  });
});

test.describe('Not found (SPEC line 74)', () => {
  test('unknown route: "Problem not found", back to all problems; axe; screenshot', async ({ page }) => {
    await setTheme(page, 'light');
    await page.goto('/this/does-not-exist');
    await expect(page.getByRole('heading', { level: 2, name: 'Problem not found' })).toBeVisible();
    await expectAxeClean(page);
    await page.screenshot({ path: `${SHOTS}/not-found.png`, fullPage: true });
    await page.getByRole('link', { name: 'Back to all problems' }).click();
    await expect(page).toHaveURL('/');
    await expect(page.getByRole('heading', { level: 1, name: 'Problems' })).toBeVisible();
  });

  test('dark theme and 375px: axe clean', async ({ page }) => {
    await setTheme(page, 'dark');
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto('/nope');
    await expect(page.getByRole('heading', { level: 2, name: 'Problem not found' })).toBeVisible();
    await expectAxeClean(page);
  });
});
