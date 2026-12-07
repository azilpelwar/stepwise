import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

// Reduced motion: axe measures contrast mid-animation otherwise (page fade-in, 300 ms theme transition).
test.use({ reducedMotion: 'reduce' });

const SHOTS = '../.harness/screenshots';
const REPO = process.env.VITE_REPO_URL || 'https://github.com/azilpelwar/stepwise';
const DOC_PATHS = ['SPEC.md', 'docs/PLAN.md', 'docs/DECISIONS.md', 'docs/design/prototype-two-sum.html'];

async function expectAxeClean(page: Page) {
  const results = await new AxeBuilder({ page }).analyze();
  const serious = results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  expect(serious, JSON.stringify(serious, null, 2)).toEqual([]);
}

async function setTheme(page: Page, theme: 'light' | 'dark') {
  await page.addInitScript((t) => localStorage.setItem('theme', t), theme);
}

test.describe('About (FR-43, FR-44, AC-10)', () => {
  test('main flow: open About from the nav, every section, build links; axe; screenshot', async ({ page }) => {
    await setTheme(page, 'light');
    await page.goto('/');
    await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'About' }).click();
    await expect(page).toHaveURL('/about');
    await expect(page.getByRole('heading', { level: 1, name: 'About Stepwise' })).toBeVisible();

    for (const name of [
      'What Stepwise is',
      'How a problem works',
      'Player shortcuts',
      'What the colours and marks mean',
      'How Stepwise was built',
      'Credits and disclaimer',
      'Licence',
    ]) {
      await expect(page.getByRole('heading', { level: 2, name })).toBeVisible();
    }

    const table = page.getByRole('table', { name: 'Player keyboard shortcuts' });
    await expect(table.locator('tbody tr')).toHaveCount(5);
    await expect(table.locator('tbody tr').first().locator('kbd')).toHaveText(['Space']);

    // Legend: the nine states drawn by the real ArrayView.
    const legend = page.getByRole('region', { name: 'What the colours and marks mean' });
    for (const state of ['default', 'active', 'compare', 'range', 'done', 'found', 'rejected', 'ghost', 'new']) {
      await expect(legend.locator(`[data-legend="${state}"] .viz-cell[data-state="${state}"]`).first()).toBeVisible();
    }

    const built = page.getByRole('region', { name: 'How Stepwise was built' });
    const links = built.getByRole('link');
    await expect(links).toHaveCount(DOC_PATHS.length);
    for (const [i, path] of DOC_PATHS.entries()) {
      await expect(links.nth(i)).toHaveAttribute('href', `${REPO}/blob/main/${path}`);
      await expect(links.nth(i)).toHaveAttribute('rel', 'noopener noreferrer');
      await expect(links.nth(i)).toHaveAttribute('target', '_blank');
    }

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
