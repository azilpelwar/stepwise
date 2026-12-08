import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/**
 * S10 Problem screen against the real API: Flow A (learn a problem), Flow B (custom input), Stage 1 / Stage 2 layout,
 * axe in light, dark and at 375px, no horizontal scroll at 375 (NFR-3), and the screenshots compared with
 * docs/design/prototype-two-sum.html (VS-60).
 */

const SHOTS = '../.harness/screenshots';

async function expectAxeClean(page: Page) {
  const results = await new AxeBuilder({ page }).analyze();
  const serious = results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  expect(serious, JSON.stringify(serious, null, 2)).toEqual([]);
}

async function setTheme(page: Page, theme: 'light' | 'dark') {
  await page.addInitScript((t) => localStorage.setItem('theme', t), theme);
}

async function noHorizontalScroll(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
}

const readout = (page: Page) => page.getByTestId('readout').first();
const play = (page: Page) => page.getByTestId('play').first();

async function stored(page: Page, key: string): Promise<unknown> {
  return page.evaluate((k) => {
    const raw = localStorage.getItem(k);
    try {
      return JSON.parse(raw ?? 'null');
    } catch {
      return raw;
    }
  }, key);
}

async function openStage2(page: Page, query = 'view=solution') {
  await page.goto(`/p/two-sum?${query}`);
  await expect(page.getByRole('heading', { name: 'Watch the solution' })).toBeVisible();
}

test.describe('Problem: Flow A (FR-7..FR-35)', () => {
  test('catalogue → Stage 1 autoplays once → hint → reveal → play, step, switch approach and language → viewed', async ({
    page,
  }) => {
    await setTheme(page, 'light');
    await page.goto('/');
    await page.getByRole('link', { name: /^#1\s*Two Sum/ }).click();
    await expect(page).toHaveURL('/p/two-sum');

    // Header (FR-7)
    await expect(page.getByRole('heading', { level: 1, name: /Two Sum/ })).toBeVisible();
    await expect(page).toHaveTitle(/Two Sum/);
    const lc = page.getByRole('link', { name: /Open on LeetCode/ });
    await expect(lc).toHaveAttribute('href', /leetcode\.com\/problems\/two-sum/);
    await expect(lc).toHaveAttribute('target', '_blank');
    await expect(page.getByRole('button', { name: /Solution/ })).toBeDisabled();
    expect(await page.evaluate(() => localStorage.getItem('stepwise.lastOpened'))).toMatch(/two-sum/);
    // Problems stays the active nav item on /p/.
    await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Problems' })).toHaveClass(
      /bg-ds-accent-soft/,
    );

    // FR-16: the explainer plays once after 400 ms, then the slug is remembered.
    await expect(play(page)).toHaveText(/Pause/, { timeout: 2000 });
    expect(await stored(page, 'stepwise.explainerPlayed')).toContain('two-sum');

    // FR-11: another example loads into the explainer.
    await page.getByTestId('example-2').click();
    await expect(page.getByTestId('example-2')).toHaveAttribute('aria-pressed', 'true');
    await expect(page).toHaveURL(/ex=2/);

    // FR-17: locked card; no solution code in the DOM (AC-8).
    await expect(page.getByRole('heading', { name: 'Solution hidden' })).toBeVisible();
    expect(await page.locator('body').innerText()).not.toContain('seen = {}');
    await page.getByRole('button', { name: 'Show a hint' }).click();
    await expect(page.getByTestId('hint')).toBeVisible();

    // Reveal (FR-18, EC-17, EC-20): explainer stops, Stage 2 opens paused at frame 0 on example 2.
    await page.getByRole('button', { name: 'Reveal solution' }).click();
    await expect(page.getByRole('heading', { name: 'Watch the solution' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Solution', exact: true })).toBeFocused();
    await expect(page).toHaveURL(/view=solution/);
    await expect(page.getByTestId('problem-bar')).toContainText('Example 2');
    await expect(play(page)).toHaveText(/Play/);
    await expect(readout(page)).toHaveText(/^Step 1 of \d+/);
    await expect(page.getByTestId('insight')).toBeVisible();
    expect(await stored(page, 'stepwise.revealed')).toContain('two-sum');

    // Play, pause, step.
    await play(page).click();
    await expect(readout(page)).not.toHaveText(/^Step 1 of/, { timeout: 4000 });
    await play(page).click();
    await expect(play(page)).toHaveText(/Play/);
    const before = await readout(page).innerText();
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowLeft');
    await expect(readout(page)).toHaveText(before);

    // Switch approach (EC-4) and language (EC-3).
    await page.getByRole('button', { name: 'Brute force' }).click();
    await expect(page.getByRole('button', { name: 'Brute force' })).toHaveAttribute('aria-pressed', 'true');
    await expect(readout(page)).toHaveText(/^Step 1 of/);
    await page.getByRole('tab', { name: 'JavaScript' }).click();
    await expect(page.getByRole('tab', { name: 'JavaScript' })).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByTestId('code')).toContainText('function');
    expect(await stored(page, 'stepwise.lang')).toBe('javascript');

    // Brute force at its end does not mark viewed; the default approach does (FR-35).
    await page.keyboard.press('End');
    expect((await stored(page, 'stepwise.viewed')) ?? []).not.toContain('two-sum');
    await page.getByRole('button', { name: 'Hash map' }).click();
    await page.keyboard.press('End');
    await expect.poll(() => stored(page, 'stepwise.viewed')).toContain('two-sum');

    // EC-20 the other way and EC-22: an example picked in Stage 2 carries back; the hint stays for the visit.
    await page.getByTestId('input-panel').getByRole('button', { name: 'Edge: duplicate values' }).click();
    await page.getByRole('button', { name: 'Hide solution' }).click();
    await expect(page.getByRole('heading', { name: 'See the problem' })).toBeVisible();
    await expect(page.getByTestId('example-3')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('hint')).toBeVisible();

    // Back in the catalogue the problem shows as viewed.
    await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Problems' }).click();
    await expect(page.getByRole('link', { name: /^#1\s*Two Sum/ })).toContainText(/Viewed/i);
  });

  test('the explainer autoplays only once per browser (FR-16)', async ({ page }) => {
    await page.goto('/p/two-sum');
    await expect(play(page)).toHaveText(/Pause/, { timeout: 2000 });
    await page.clock.install();
    await page.reload();
    await expect(page.getByRole('heading', { name: 'See the problem' })).toBeVisible();
    await page.clock.runFor(2000);
    await expect(play(page)).toHaveText(/Play/);
    await expect(readout(page)).toHaveText(/^Step 1 of/);
  });
});

test.describe('Problem: Stage 1 and Stage 2 views', () => {
  test.use({ reducedMotion: 'reduce' });

  test('Stage 1 light: IO rows, constraints, examples, explainer, locked card; axe; screenshot', async ({ page }) => {
    await setTheme(page, 'light');
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/p/two-sum');
    await expect(page.getByRole('heading', { name: 'See the problem' })).toBeVisible();
    await expect(page.getByRole('list', { name: 'Input and output' }).locator('li')).toHaveCount(3);
    await expect(page.getByTestId('example-1')).toContainText('nums = [3, 8, 11, 5], target = 13 → [1, 3]');
    await expect(page.getByText('Real world')).toBeVisible();
    for (const label of ['Input', 'Goal', 'Answer', 'Watch out'])
      await expect(page.getByRole('button', { name: `Jump to ${label}` })).toBeVisible();
    // FR-9: hovering an IO row highlights the badge.
    await page.locator('[data-io-row="target"]').hover();
    await expect(page.getByTestId('target-badge')).toHaveAttribute('data-emphasized', 'true');
    await page.mouse.move(0, 0);
    // Reduced motion: no autoplay (EC-11), the scrubber still works.
    await expect(play(page)).toHaveText(/Play/);
    await page.keyboard.press('End');
    await expect(play(page)).toHaveText(/Replay/);
    await page.keyboard.press('Home');
    await expectAxeClean(page);
    await page.screenshot({ path: `${SHOTS}/problem-stage1.png`, fullPage: true });
  });

  test('Stage 1 dark: axe clean; screenshot', async ({ page }) => {
    await setTheme(page, 'dark');
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/p/two-sum');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect(page.getByRole('heading', { name: 'See the problem' })).toBeVisible();
    await expectAxeClean(page);
    await page.screenshot({ path: `${SHOTS}/problem-stage1-dark.png`, fullPage: true });
  });

  test('Stage 1 at 390/375: one column, sticky lock buttons, no horizontal scroll; axe; screenshot', async ({
    page,
  }) => {
    await setTheme(page, 'light');
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/p/two-sum');
    await expect(page.getByRole('heading', { name: 'See the problem' })).toBeVisible();
    await expect(page.locator('.sw-lockbtns')).toHaveCSS('position', 'fixed');
    // Constraints start collapsed below 640px.
    await expect(page.locator('details.sw-cons')).not.toHaveAttribute('open');
    await noHorizontalScroll(page);
    // Screenshot only: the sticky top bar would otherwise be painted mid-page in a full-page capture.
    await page.addStyleTag({ content: 'header.sticky { position: static !important; }' });
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await page.screenshot({ path: `${SHOTS}/problem-stage1-390.png`, fullPage: true });
    await page.setViewportSize({ width: 375, height: 812 });
    await noHorizontalScroll(page);
    await expectAxeClean(page);
  });

  test('S-2 / S-3 layouts: Stage 1 40/60 and Stage 2 60/40 from 900px; one column below 900px', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('stepwise.explainerPlayed', '["two-sum"]'));
    const cols = (sel: string) =>
      page.evaluate(
        (s) =>
          [...document.querySelectorAll(`${s} > .sw-col`)]
            .map((c) => c.getBoundingClientRect())
            .map((r) => ({ x: r.x, w: r.width })),
        sel,
      );
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/p/two-sum');
    await expect(page.getByTestId('problem-card')).toBeVisible();
    let [a, b] = await cols('.sw-grid[data-stage="1"]');
    expect(a!.w / (a!.w + b!.w)).toBeCloseTo(0.4, 1);
    expect(b!.x).toBeGreaterThan(a!.x);
    await page.setViewportSize({ width: 899, height: 900 });
    [a, b] = await cols('.sw-grid[data-stage="1"]');
    expect(b!.x).toBe(a!.x);
    await page.setViewportSize({ width: 1280, height: 900 });
    await openStage2(page);
    [a, b] = await cols('.sw-grid[data-stage="2"]');
    expect(a!.w / (a!.w + b!.w)).toBeCloseTo(0.6, 1);
    expect(b!.x).toBeGreaterThan(a!.x);
    await page.setViewportSize({ width: 899, height: 900 });
    [a, b] = await cols('.sw-grid[data-stage="2"]');
    expect(b!.x).toBe(a!.x);
  });

  test('Stage 2 hash map at the found frame, light: axe; screenshot', async ({ page }) => {
    await setTheme(page, 'light');
    await page.setViewportSize({ width: 1280, height: 900 });
    await openStage2(page);
    await page.keyboard.press('End');
    await page.keyboard.press('ArrowLeft');
    await expect(page.getByTestId('narration')).toContainText('Found the pair');
    await expect(page.getByTestId('narration')).toBeVisible();
    await expect(page.getByTestId('code').locator('[data-current="true"]').first()).toBeVisible();
    await expect(page.getByTestId('variables')).toBeVisible();
    await expect(page.getByRole('table')).toContainText('optimal');
    await expectAxeClean(page);
    await page.screenshot({ path: `${SHOTS}/problem-stage2-hash-found.png`, fullPage: true });
  });

  test('Stage 2 hash map, dark: axe; screenshot', async ({ page }) => {
    await setTheme(page, 'dark');
    await page.setViewportSize({ width: 1280, height: 900 });
    await openStage2(page);
    await page.keyboard.press('End');
    await page.keyboard.press('ArrowLeft');
    await expectAxeClean(page);
    await page.screenshot({ path: `${SHOTS}/problem-stage2-hash-found-dark.png`, fullPage: true });
  });

  test('the success link is drawn only on the found frame and never over the need row or the result card', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    for (const width of [1280, 375]) {
      await page.setViewportSize({ width, height: 900 });
      await openStage2(page);
      await page.keyboard.press('End');
      await expect(page.getByTestId('readout').first()).toHaveText(/^Step (\d+) of \1$/);
      // Return frame: result card shown, no link.
      await expect(page.locator('.viz-out')).toBeVisible();
      await expect(page.getByTestId('effect-links').locator('path')).toHaveCount(0);
      await page.keyboard.press('ArrowLeft');
      const path = page.getByTestId('effect-links').locator('path').first();
      await expect(path).toBeAttached();
      const layering = await page.evaluate(() => {
        const ovl = document.querySelector<SVGSVGElement>('[data-testid="effect-links"]')!;
        const p = ovl.querySelector('path')!.getBoundingClientRect();
        const z = (el: Element) => Number(getComputedStyle(el).zIndex) || 0;
        return [...document.querySelectorAll('.viz-needrow, .viz-out')].map((el) => {
          const r = el.getBoundingClientRect();
          const cs = getComputedStyle(el);
          const overlaps = r.left < p.right && p.left < r.right && r.top < p.bottom && p.top < r.bottom;
          const above = cs.position !== 'static' && z(el) > z(ovl) && cs.backgroundColor !== 'rgba(0, 0, 0, 0)';
          return { overlaps, above };
        });
      });
      expect(layering.length).toBeGreaterThan(0);
      for (const l of layering) expect(!l.overlaps || l.above).toBe(true);
    }
  });

  test('Stage 2 at 390/375: fixed player, compact code, collapsed panels, no horizontal scroll; axe; screenshot', async ({
    page,
  }) => {
    await setTheme(page, 'light');
    await page.setViewportSize({ width: 390, height: 844 });
    await openStage2(page);
    await page.keyboard.press('End');
    await expect(page.locator('.sw-player-fixed')).toHaveCSS('position', 'fixed');
    await expect(page.getByRole('button', { name: 'Show full code' })).toBeVisible();
    expect(await page.getByTestId('code').locator('[data-line]').count()).toBeLessThanOrEqual(5);
    await expect(page.getByRole('button', { name: /Variables/ })).toHaveAttribute('aria-expanded', 'false');
    await expect(page.getByRole('button', { name: /^Input/ })).toHaveAttribute('aria-expanded', 'false');
    await noHorizontalScroll(page);
    // Screenshot only: the sticky top bar would otherwise be painted mid-page in a full-page capture.
    await page.addStyleTag({ content: 'header.sticky { position: static !important; }' });
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await page.screenshot({ path: `${SHOTS}/problem-stage2-hash-found-390.png`, fullPage: true });
    await page.setViewportSize({ width: 375, height: 812 });
    await noHorizontalScroll(page);
    await expectAxeClean(page);
  });

  test('Stage 2 brute force ends on the comparison bars; screenshot', async ({ page }) => {
    await setTheme(page, 'light');
    await page.setViewportSize({ width: 1280, height: 900 });
    await openStage2(page, 'view=solution&approach=brute-force');
    await page.keyboard.press('End');
    await expect(page.getByTestId('comparison-bars')).toBeVisible();
    await expect(page.getByTestId('comparison-bars')).toContainText('Brute force');
    await expectAxeClean(page);
    await page.screenshot({ path: `${SHOTS}/problem-stage2-brute-bars.png`, fullPage: true });
  });
});

test.describe('Problem: Flow B, custom input (FR-40, FR-41, EC-8, EC-9, EC-23)', () => {
  test.use({ reducedMotion: 'reduce' });

  test('invalid input shows field errors and does not run; valid input restarts without a scenario', async ({
    page,
  }) => {
    await openStage2(page);
    const panel = page.getByTestId('input-panel');
    await panel.getByRole('button', { name: 'Custom' }).click();
    const nums = panel.getByRole('textbox', { name: 'nums' });
    const target = panel.getByRole('textbox', { name: 'target' });

    await nums.fill('1, x');
    await panel.getByRole('button', { name: 'Run' }).click();
    await expect(panel.getByRole('alert').first()).toHaveText(/Use whole numbers separated by commas/);
    await expect(page.getByTestId('problem-bar')).toContainText('Example 1');

    // EC-8: a broken guarantee (two pairs) shows the specific message.
    await nums.fill('1, 2, 3, 4');
    await target.fill('5');
    await panel.getByRole('button', { name: 'Run' }).click();
    await expect(panel.getByRole('alert').first()).toContainText('exactly one pair');
    await expect(page.getByTestId('problem-bar')).toContainText('Example 1');

    await nums.fill('5, 9, 14, 20');
    await target.fill('23');
    await panel.getByRole('button', { name: 'Run' }).click();
    await expect(page.getByTestId('problem-bar')).toContainText('Custom · nums = [5, 9, 14, 20], target = 23 → [1, 2]');
    await expect(readout(page)).toHaveText(/^Step 1 of/);
    await expect(page).toHaveURL(/in=/);
    // EC-23: no scenario strip and no names, narration still present.
    await expect(page.getByText('Real world')).toHaveCount(0);
    await page.keyboard.press('End');
    await expect(page.getByTestId('narration')).not.toBeEmpty();

    // The custom input survives a reload through the URL.
    await page.reload();
    await expect(page.getByTestId('problem-bar')).toContainText('Custom · nums = [5, 9, 14, 20]');
  });

  test('EC-6: the largest allowed input fits at 1024px without horizontal scroll', async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 800 });
    await openStage2(page);
    const panel = page.getByTestId('input-panel');
    await panel.getByRole('button', { name: 'Custom' }).click();
    const nums = Array.from({ length: 12 }, (_, i) => (i === 10 ? -99 : i === 11 ? 99 : -90 + i));
    await panel.getByRole('textbox', { name: 'nums' }).fill(nums.join(', '));
    await panel.getByRole('textbox', { name: 'target' }).fill('0');
    await panel.getByRole('button', { name: 'Run' }).click();
    await expect(page.getByTestId('problem-bar')).toContainText('Custom');
    await page.keyboard.press('End');
    await noHorizontalScroll(page);
  });
});

test.describe('Problem view chunk fails to load (stale deploy)', () => {
  test('shows the reload alert inside the shell; Reload loads the page again', async ({ page }) => {
    await setTheme(page, 'light');
    // The production chunk (assets/ProblemView-<hash>.js) and the same module under the dev server.
    let block = true;
    const abort = (route: import('@playwright/test').Route) => (block ? route.abort() : route.continue());
    await page.route('**/assets/ProblemView-*.js', abort);
    await page.route('**/src/pages/ProblemView.tsx*', abort);
    await page.goto('/p/two-sum');
    const alert = page.getByRole('alert');
    await expect(alert).toContainText('This page could not load. Reload to get the latest version.');
    await expect(page.getByRole('banner')).toContainText('Stepwise');
    await expectAxeClean(page);
    block = false;
    await alert.getByRole('button', { name: 'Reload' }).click();
    await expect(page.getByRole('heading', { level: 1, name: /Two Sum/ })).toBeVisible();
  });
});
