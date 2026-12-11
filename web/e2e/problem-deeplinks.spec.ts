import { expect, test, type Page } from '@playwright/test';

/**
 * S10 deep links and page states against the real API: Flow C (share a moment), FR-49 fallbacks (EC-2),
 * `view=solution` (EC-18), replaceState history, Copy link fallback (EC-15), header actions, EC-1, EC-12, EC-13.
 */

test.use({ reducedMotion: 'reduce' });

const readout = (page: Page) => page.getByTestId('readout').first();

test.describe('Problem deep links (FR-49, Flow C)', () => {
  test('an old slug link moves to the short /p/<id> address and keeps its params (D-057)', async ({ page }) => {
    await page.goto('/p/longest-substring-without-repeating-characters?view=solution&lang=javascript');
    await expect(page).toHaveURL('/p/4?view=solution&approach=window-jump&lang=javascript&ex=1');
    await expect(page.getByRole('heading', { level: 1, name: /Longest Substring/ })).toBeVisible();
  });

  test('Flow C: Copy link encodes stage, approach, language, example and frame; the recipient opens the same frame', async ({
    page,
    context,
    browser,
  }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.goto('/p/two-sum?view=solution&approach=brute-force&lang=typescript&ex=2');
    await expect(page.getByRole('heading', { name: 'Watch the solution' })).toBeVisible();
    for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowRight');
    const step = await readout(page).innerText();
    expect(step).toMatch(/^Step 4 of/);
    // The address bar never carries the frame (FR-49).
    expect(page.url()).not.toContain('frame=');

    await page.getByRole('button', { name: 'Copy link' }).click();
    await expect(page.getByRole('button', { name: 'Copied' })).toBeVisible();
    const link = await page.evaluate(() => navigator.clipboard.readText());
    const url = new URL(link);
    expect(url.pathname).toBe('/p/1');
    expect(Object.fromEntries(url.searchParams)).toEqual({
      view: 'solution',
      approach: 'brute-force',
      lang: 'typescript',
      ex: '2',
      frame: '3',
    });

    // A fresh browser (no stored state) opens the same moment.
    const other = await browser.newContext({ reducedMotion: 'reduce' });
    const recipient = await other.newPage();
    await recipient.goto(link);
    await expect(recipient.getByRole('heading', { name: 'Watch the solution' })).toBeVisible();
    await expect(recipient.getByTestId('readout').first()).toHaveText(step);
    await expect(recipient.getByRole('tab', { name: 'TypeScript' })).toHaveAttribute('aria-selected', 'true');
    await expect(recipient.getByRole('button', { name: 'Brute force' })).toHaveAttribute('aria-pressed', 'true');
    await expect(recipient.getByTestId('problem-bar')).toContainText('Example 2');
    await other.close();
  });

  test('a custom input travels in the link', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.goto('/p/two-sum?view=solution');
    const panel = page.getByTestId('input-panel');
    await panel.getByRole('button', { name: 'Custom' }).click();
    await panel.getByRole('textbox', { name: 'nums' }).fill('4, 6, 1');
    await panel.getByRole('textbox', { name: 'target' }).fill('7');
    await panel.getByRole('button', { name: 'Run' }).click();
    await expect(page.getByTestId('problem-bar')).toContainText('Custom · nums = [4, 6, 1], target = 7');
    await page.getByRole('button', { name: 'Copy link' }).click();
    const link = await page.evaluate(() => navigator.clipboard.readText());
    expect(new URL(link).searchParams.get('in')).toBeTruthy();
    await page.goto(link);
    await expect(page.getByTestId('problem-bar')).toContainText('Custom · nums = [4, 6, 1], target = 7');
  });

  test('EC-18: view=solution opens Stage 2 directly and remembers the slug as revealed', async ({ page }) => {
    await page.goto('/p/two-sum?view=solution');
    await expect(page.getByRole('heading', { name: 'Watch the solution' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Solution hidden' })).toHaveCount(0);
    await expect(readout(page)).toHaveText(/^Step 1 of/);
    // Without parameters the revealed state now opens Stage 2; view=problem forces Stage 1.
    await page.goto('/p/two-sum');
    await expect(page.getByRole('heading', { name: 'Watch the solution' })).toBeVisible();
    await page.goto('/p/two-sum?view=problem');
    await expect(page.getByRole('heading', { name: 'See the problem' })).toBeVisible();
    await expect(page.getByRole('button', { name: /Solution/ })).toBeEnabled();
  });

  test('EC-2: malformed parameters fall back and never crash', async ({ page }) => {
    await page.goto('/p/two-sum?view=zzz&approach=nope&lang=java&ex=99&frame=abc');
    await expect(page.getByRole('heading', { name: 'See the problem' })).toBeVisible();
    await expect(page.getByTestId('example-1')).toHaveAttribute('aria-pressed', 'true');

    await page.goto('/p/two-sum?view=solution&approach=nope&lang=java&ex=-3&frame=99999');
    await expect(page.getByRole('heading', { name: 'Watch the solution' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Hash map' })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('tab', { name: 'Python' })).toHaveAttribute('aria-selected', 'true');
    // An out-of-range frame clamps to the last one.
    const text = await readout(page).innerText();
    const [, at, of] = /Step (\d+) of (\d+)/.exec(text) ?? [];
    expect(at).toBe(of);

    // Frames must be plain digits: 1e1 and 0x5 open frame 0.
    for (const bad of ['1e1', '0x5']) {
      await page.goto(`/p/two-sum?view=solution&frame=${bad}`);
      await expect(readout(page)).toHaveText(/^Step 1 of/);
    }

    await page.goto('/p/two-sum?view=solution&in=%%%broken');
    await expect(page.getByText('The shared input could not be loaded.')).toBeVisible();
    await expect(page.getByTestId('problem-bar')).toContainText('Example 1');
  });

  test('on open the URL is normalized once with replace: no frame, bad values fixed', async ({ page }) => {
    await page.goto('/');
    await page.goto('/p/two-sum?frame=3&lang=java');
    await expect(page).toHaveURL(/lang=python/);
    const url = new URL(page.url());
    expect(url.searchParams.has('frame')).toBe(false);
    expect(Object.fromEntries(url.searchParams)).toEqual({
      view: 'problem',
      approach: 'hash-map',
      lang: 'python',
      ex: '1',
    });
    // Replaced, not pushed: Back leaves the page.
    await page.goBack();
    await expect(page).toHaveURL('/');
    // A bare address stays bare.
    await page.goto('/p/two-sum');
    await expect(page.getByRole('heading', { name: 'See the problem' })).toBeVisible();
    expect(new URL(page.url()).search).toBe('');
  });

  test('stage, approach, language and example changes replace the history entry (no frame in the URL)', async ({
    page,
  }) => {
    await page.goto('/');
    await page.goto('/p/two-sum');
    await page.getByTestId('example-3').click();
    await expect(page).toHaveURL(/ex=3/);
    await page.getByRole('button', { name: 'Reveal solution' }).click();
    await expect(page).toHaveURL(/view=solution/);
    await page.getByRole('tab', { name: 'JavaScript' }).click();
    await expect(page).toHaveURL(/lang=javascript/);
    await page.keyboard.press('ArrowRight');
    expect(page.url()).not.toContain('frame=');
    await page.goBack();
    await expect(page).toHaveURL('/');
  });
});

test.describe('Problem page states and header (FR-7, EC-1, EC-12, EC-13, EC-15)', () => {
  test('EC-1: an unknown slug shows Not found', async ({ page }) => {
    await page.goto('/p/no-such-problem');
    await expect(page.getByRole('heading', { level: 1, name: 'Not found' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Back to all problems' })).toBeVisible();
  });

  test('EC-13: API unreachable shows the error and "Try again" recovers', async ({ page }) => {
    await page.route('**/api/problems/two-sum', (route) => route.abort());
    await page.goto('/p/two-sum');
    await expect(page.getByRole('alert')).toBeVisible({ timeout: 10_000 });
    await page.unroute('**/api/problems/two-sum');
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(page.getByRole('heading', { level: 1, name: /Two Sum/ })).toBeVisible();
  });

  test('EC-12: works without localStorage', async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', {
        get() {
          throw new Error('denied');
        },
      });
    });
    await page.goto('/p/two-sum');
    await expect(page.getByRole('heading', { name: 'See the problem' })).toBeVisible();
    await page.getByRole('button', { name: 'Bookmark' }).click();
    await expect(page.getByRole('button', { name: 'Bookmark' })).toHaveAttribute('aria-pressed', 'true');
    await page.getByRole('button', { name: 'Reveal solution' }).click();
    await expect(page.getByRole('heading', { name: 'Watch the solution' })).toBeVisible();
  });

  test('bookmark toggles and persists', async ({ page }) => {
    await page.goto('/p/two-sum');
    const bookmark = page.getByRole('button', { name: 'Bookmark' });
    await expect(bookmark).toHaveAttribute('aria-pressed', 'false');
    await bookmark.click();
    await expect(bookmark).toHaveAttribute('aria-pressed', 'true');
    await page.reload();
    await expect(page.getByRole('button', { name: 'Bookmark' })).toHaveAttribute('aria-pressed', 'true');
  });

  test('EC-15: without a clipboard, Copy link selects the URL and says "Press Ctrl+C to copy"', async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'clipboard', {
        value: { writeText: () => Promise.reject(new Error('denied')) },
      });
      document.execCommand = () => false;
    });
    await page.goto('/p/two-sum');
    await page.getByRole('button', { name: 'Copy link' }).click();
    const field = page.getByRole('textbox', { name: 'Press Ctrl+C to copy' });
    await expect(field).toBeVisible();
    await expect(field).toBeFocused();
    await expect(field).toHaveValue(/\/p\/two-sum\?view=problem/);
  });
});
