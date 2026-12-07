import { expect, test, type Page } from '@playwright/test';

/**
 * /security-audit (S26) against the real API: hostile text typed into custom inputs, hostile shared links (`in=`,
 * FR-49) and tampered localStorage are handled as data (NFR-5, EC-2): no script runs, no HTML is injected, no
 * prototype is polluted, the page never crashes.
 */

test.use({ reducedMotion: 'reduce' });

const XSS = '<img src=x onerror="window.__xss=1">';
const b64url = (s: string) => Buffer.from(s, 'utf8').toString('base64url');

/** Fails the test on any dialog (alert), uncaught page error or injected element. */
function guard(page: Page) {
  const problems: string[] = [];
  page.on('dialog', (d) => {
    problems.push(`dialog: ${d.message()}`);
    void d.dismiss();
  });
  page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
  return async () => {
    const state = await page.evaluate(() => ({
      xss: (window as unknown as { __xss?: number }).__xss ?? null,
      polluted: ({} as Record<string, unknown>).polluted ?? null,
      injected: document.querySelectorAll('img[src="x"]').length,
    }));
    expect(problems).toEqual([]);
    expect(state).toEqual({ xss: null, polluted: null, injected: 0 });
  };
}

test.describe('Security: hostile input stays data (NFR-5)', () => {
  test('markup typed into a custom string input is rejected with the format message and never rendered', async ({
    page,
  }) => {
    const check = guard(page);
    await page.goto('/p/longest-substring-without-repeating-characters?view=solution');
    const panel = page.getByTestId('input-panel');
    await panel.getByRole('button', { name: 'Custom' }).click();
    await panel.getByRole('textbox', { name: 's' }).fill(XSS);
    await panel.getByRole('button', { name: 'Run' }).click();
    await expect(panel.getByRole('alert').first()).toContainText('lowercase letters');
    await expect(page.getByTestId('problem-bar')).toContainText('Example 1');
    await check();
  });

  test('a shared link whose `in` holds markup or prototype keys loads safely', async ({ page }) => {
    const check = guard(page);
    // Markup in a string input: rejected → Example 1 with the FR-49 notice.
    await page.goto(
      `/p/longest-substring-without-repeating-characters?view=solution&in=${b64url(JSON.stringify({ s: XSS }))}`,
    );
    await expect(page.getByText('The shared input could not be loaded.')).toBeVisible();
    await expect(page.getByTestId('problem-bar')).toContainText('Example 1');

    // `__proto__` / `constructor` keys next to a valid input: dropped, the valid input runs, nothing is polluted.
    const json =
      '{"__proto__":{"polluted":true},"constructor":{"prototype":{"polluted":true}},"nums":[2,7],"target":9}';
    await page.goto(`/p/two-sum?view=solution&in=${b64url(json)}`);
    await expect(page.getByTestId('problem-bar')).toContainText('Custom · nums = [2, 7], target = 9');
    await expect(page.getByText('The shared input could not be loaded.')).toHaveCount(0);

    // Huge numbers and deep nesting: rejected with the notice.
    for (const bad of [
      '{"nums":[1e308,-1e308],"target":0}',
      `{"nums":${'['.repeat(900)}${']'.repeat(900)},"target":1}`,
    ]) {
      await page.goto(`/p/two-sum?view=solution&in=${b64url(bad)}`);
      await expect(page.getByText('The shared input could not be loaded.')).toBeVisible();
      await expect(page.getByTestId('problem-bar')).toContainText('Example 1');
    }
    await check();
  });

  test('tampered localStorage values never crash the app or reach the page as HTML', async ({ page }) => {
    const check = guard(page);
    await page.addInitScript((xss) => {
      if (sessionStorage.getItem('seeded')) return;
      sessionStorage.setItem('seeded', '1');
      localStorage.setItem('stepwise.viewed', '{"__proto__":{"polluted":true}}');
      localStorage.setItem('stepwise.bookmarks', '[{"__proto__":{"polluted":true}}, 42, null]');
      localStorage.setItem('stepwise.revealed', 'not json');
      localStorage.setItem('stepwise.lastOpened', xss);
      localStorage.setItem('stepwise.lang', xss);
      localStorage.setItem('stepwise.speed', '1e308');
      localStorage.setItem('theme', '"><script>window.__xss=1</script>');
    }, XSS);
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1, name: 'Problems' })).toBeVisible();
    await expect(page.getByText('0 of 13 viewed')).toBeVisible();
    await page.goto('/p/two-sum?view=solution');
    await expect(page.getByTestId('problem-bar')).toContainText('Example 1');
    // The stored language is not one of ours: Python, the default (FR-36).
    await expect(page.getByRole('tab', { name: 'Python', selected: true })).toBeVisible();
    await check();
  });
});
