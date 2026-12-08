import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

// Reduced motion: axe measures contrast mid-animation otherwise (page fade-in, 300 ms theme transition).
test.use({ reducedMotion: 'reduce' });

const FOOTER =
  'Not affiliated with LeetCode. Problem summaries, examples and scenarios are original. Solutions are MIT licensed.';

test.describe('App shell (FR-1, FR-2, FR-52)', () => {
  test('brand, nav and the footer on every screen', async ({ page }) => {
    for (const path of ['/', '/p/two-sum', '/no-such-page']) {
      await page.goto(path);
      await expect(page.getByRole('banner')).toContainText('Stepwise');
      // FR-2 sentence word for word in its own paragraph, then the author line (CR-5.5).
      await expect(page.getByRole('contentinfo').locator('p')).toHaveText([
        FOOTER,
        'More apps by Ankur Zilpelwar: zilpelwar.com',
      ]);
    }
    await page.goto('/');
    const nav = page.getByRole('navigation', { name: 'Main' });
    await expect(nav.getByRole('link', { name: 'Problems' })).toHaveAttribute('aria-current', 'page');
    await expect(nav.getByRole('link', { name: 'About' })).toHaveAttribute('href', '/about');
  });

  test('theme follows the OS until chosen, then the choice survives a reload', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await page.emulateMedia({ colorScheme: 'light' });
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');

    await page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: 'Switch to dark theme' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    expect(await page.evaluate(() => localStorage.getItem('theme'))).toBe('dark');
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    // A chosen theme no longer follows the OS.
    await page.emulateMedia({ colorScheme: 'light' });
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  });

  test('unknown route shows the not-found view and passes axe', async ({ page }) => {
    await page.goto('/no-such-page');
    await expect(page.getByRole('heading', { name: 'Problem not found' })).toBeVisible();
    const results = await new AxeBuilder({ page }).analyze();
    const serious = results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
    expect(serious, JSON.stringify(serious, null, 2)).toEqual([]);
    await page.getByRole('link', { name: 'Back to all problems' }).click();
    await expect(page).toHaveURL('/');
  });

  test('the shell publishes the mobile nav height as --app-nav-h; fixed bars sit right above the nav', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto('/p/two-sum?view=solution');
    const mobile = page.getByRole('navigation', { name: 'Main mobile' });
    const navBox = (await mobile.boundingBox())!;
    const navVar = () =>
      page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--app-nav-h').trim());
    await expect.poll(navVar).toBe(`${Math.round(navBox.height)}px`);
    const player = (await page.locator('.sw-player-fixed').boundingBox())!;
    expect(Math.abs(player.y + player.height - navBox.y)).toBeLessThanOrEqual(1);
    // From md the bottom nav is hidden and the variable drops to 0.
    await page.setViewportSize({ width: 1024, height: 812 });
    await expect.poll(navVar).toBe('0px');
  });

  test('the /api proxy keeps the prefix: /api/nope reaches the API and gets its 404 JSON', async ({ request }) => {
    const res = await request.get('/api/nope');
    expect(res.status()).toBe(404);
    expect(await res.json()).toEqual({ error: 'not_found', message: 'Route not found' });
  });
});
