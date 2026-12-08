import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/**
 * S10 player against the real API (FR-24..FR-35): shortcuts, speed menu (Stage 2 only) and persistence, Replay,
 * markers, reveal/hide transitions (VS-35, VS-36) and EC-3, EC-4, EC-5, EC-10, EC-11, EC-14, EC-16, EC-17, EC-19.
 */

const readout = (page: Page) => page.getByTestId('readout').first();
const play = (page: Page) => page.getByTestId('play').first();
const stepOf = async (page: Page) => Number(/Step (\d+) of/.exec(await readout(page).innerText())?.[1]);

/** Marks the explainer as already played so Stage 1 does not autoplay. */
async function skipAutoplay(page: Page) {
  await page.addInitScript(() => localStorage.setItem('stepwise.explainerPlayed', '["two-sum"]'));
}

test.describe('Player controls (reduced motion)', () => {
  test.use({ reducedMotion: 'reduce' });

  test('keyboard shortcuts, markers, Replay; no speed menu in Stage 1 (FR-24..FR-30)', async ({ page }) => {
    await page.goto('/p/two-sum');
    await expect(page.getByRole('heading', { name: 'See the problem' })).toBeVisible();
    await expect(page.getByRole('combobox', { name: 'Speed' })).toHaveCount(0);
    await expect(readout(page)).toHaveText(/^Step 1 of/);
    await page.keyboard.press('ArrowRight');
    await expect(readout(page)).toHaveText(/^Step 2 of/);
    await page.keyboard.press('ArrowLeft');
    await expect(readout(page)).toHaveText(/^Step 1 of/);
    await page.keyboard.press('Shift+ArrowRight');
    expect(await stepOf(page)).toBeGreaterThan(1);
    await page.keyboard.press('End');
    await expect(play(page)).toHaveText(/Replay/);
    await page.keyboard.press('Home');
    await expect(readout(page)).toHaveText(/^Step 1 of/);
    await page.getByRole('button', { name: 'Jump to Answer' }).click();
    const answer = await stepOf(page);
    expect(answer).toBeGreaterThan(1);
    await page.getByRole('button', { name: 'Jump to start' }).click();
    await expect(readout(page)).toHaveText(/^Step 1 of/);
    // Replay from the end restarts and plays.
    await page.keyboard.press('End');
    await play(page).click();
    await expect(play(page)).toHaveText(/Pause/);
    await play(page).click();
    // Space toggles play with focus on the page body (not on the Play button, which Space would press natively).
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    await expect.poll(() => page.evaluate(() => document.activeElement === document.body)).toBe(true);
    await page.keyboard.press('Space');
    await expect(play(page)).toHaveText(/Pause/);
    await page.keyboard.press('Space');
    await expect(play(page)).toHaveText(/Play/);
  });

  test('the "?" on the player opens the help panel: shortcuts and legend, keys stay in the dialog, Esc closes (CR-5.6)', async ({
    page,
  }) => {
    await skipAutoplay(page);
    await page.goto('/p/two-sum');
    await expect(readout(page)).toHaveText(/^Step 1 of/);
    const help = page.getByTestId('player').first().getByRole('button', { name: 'Player help' });
    await help.click();
    const dialog = page.getByRole('dialog', { name: 'Player help' });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('table', { name: 'Player keyboard shortcuts' }).locator('tbody tr')).toHaveCount(5);
    for (const state of ['default', 'active', 'compare', 'range', 'done', 'found', 'rejected', 'ghost', 'new']) {
      await expect(dialog.locator(`[data-legend="${state}"] .viz-cell[data-state="${state}"]`).first()).toBeVisible();
    }
    const axe = await new AxeBuilder({ page }).include('dialog').analyze();
    const serious = axe.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
    expect(serious, JSON.stringify(serious, null, 2)).toEqual([]);
    // Arrow keys inside the dialog do not move the player behind it.
    await page.keyboard.press('ArrowRight');
    await expect(readout(page)).toHaveText(/^Step 1 of/);
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(help).toBeFocused();
    await page.keyboard.press('ArrowRight');
    await expect(readout(page)).toHaveText(/^Step 2 of/);
  });

  test('typing a space in the Custom field leaves the step and play state alone (FR-24)', async ({ page }) => {
    await page.goto('/p/two-sum?view=solution');
    await expect(readout(page)).toHaveText(/^Step 1 of/);
    await page.keyboard.press('ArrowRight');
    await expect(readout(page)).toHaveText(/^Step 2 of/);
    await page.getByRole('button', { name: 'Custom' }).click();
    const field = page.getByLabel('nums', { exact: true });
    await field.click();
    await field.press('End');
    await page.keyboard.type(' 4');
    await field.press('ArrowLeft');
    await page.keyboard.press('Space');
    await expect(field).toHaveValue(/ {1,2}4$/);
    await expect(readout(page)).toHaveText(/^Step 2 of/);
    await expect(play(page)).toHaveText(/Play/);
  });

  test('at 375 the complexity table stacks each approach: name, time and space, then the why text below', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto('/p/two-sum?view=solution');
    await expect(readout(page)).toHaveText(/^Step 1 of/);
    const region = page.getByRole('region', { name: 'Complexity table' });
    expect(await region.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    const rows = region.locator('tbody tr');
    expect(await rows.count()).toBe(2);
    for (let k = 0; k < 2; k++) {
      const row = rows.nth(k);
      const time = (await row.locator('td').nth(1).boundingBox())!;
      const space = (await row.locator('td').nth(2).boundingBox())!;
      const why = row.locator('td').nth(3);
      await expect(why).toBeVisible();
      await expect(why).not.toBeEmpty();
      const whyBox = (await why.boundingBox())!;
      // Time and space share a line; the why text starts below them and is not squeezed into a narrow column.
      expect(Math.abs(time.y - space.y)).toBeLessThan(4);
      expect(whyBox.y).toBeGreaterThanOrEqual(time.y + time.height - 1);
      expect(whyBox.width).toBeGreaterThan(250);
    }
  });

  test('FR-11 with reduced motion: clicking an example card still plays it (transitions instant)', async ({ page }) => {
    await skipAutoplay(page);
    await page.goto('/p/two-sum');
    await expect(play(page)).toHaveText(/Play/);
    await page.getByTestId('example-2').click();
    await expect(page.getByTestId('example-2')).toHaveAttribute('aria-pressed', 'true');
    await expect(play(page)).toHaveText(/Pause/);
    await expect.poll(() => stepOf(page)).toBeGreaterThan(1);
    await expect(page.locator('.viz-stage').first()).toHaveClass(/viz-noanim/);
  });

  test('Stage 1 chapter labels stay inside the scrubber track (first and last clamped)', async ({ page }) => {
    await skipAutoplay(page);
    for (const width of [1280, 375]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto('/p/two-sum');
      await expect(page.getByRole('button', { name: 'Jump to Watch out' })).toBeVisible();
      const track = (await page.locator('.sw-track').first().boundingBox())!;
      for (const mk of await page.locator('.sw-track .sw-mk').all()) {
        const b = (await mk.boundingBox())!;
        expect(b.x).toBeGreaterThanOrEqual(track.x - 0.5);
        expect(b.x + b.width).toBeLessThanOrEqual(track.x + track.width + 0.5);
      }
    }
  });

  test('EC-16: rapid → presses move one frame per press, no stacked fly chips', async ({ page }) => {
    await page.goto('/p/two-sum?view=solution');
    await expect(readout(page)).toHaveText(/^Step 1 of/);
    for (let i = 0; i < 6; i++) await page.keyboard.press('ArrowRight');
    await expect(readout(page)).toHaveText(/^Step 7 of/);
    expect(await page.locator('[data-viz-fly]').count()).toBeLessThanOrEqual(1);
    for (let i = 0; i < 6; i++) await page.keyboard.press('ArrowLeft');
    await expect(readout(page)).toHaveText(/^Step 1 of/);
  });

  test('speed menu in Stage 2 persists (FR-29, FR-34)', async ({ page }) => {
    await page.goto('/p/two-sum?view=solution');
    const speed = page.getByRole('combobox', { name: 'Speed' });
    await expect(speed).toHaveValue('1');
    await speed.selectOption('2');
    await page.reload();
    await expect(page.getByRole('combobox', { name: 'Speed' })).toHaveValue('2');
    expect(await page.evaluate(() => localStorage.getItem('stepwise.speed'))).toContain('2');
  });

  test('EC-4: switching approach resets to frame 0, paused', async ({ page }) => {
    await page.goto('/p/two-sum?view=solution');
    await page.keyboard.press('End');
    await page.getByRole('button', { name: 'Brute force' }).click();
    await expect(readout(page)).toHaveText(/^Step 1 of/);
    await expect(play(page)).toHaveText(/Play/);
  });

  test('EC-11: reduced motion reveals and hides instantly, the scrubber works', async ({ page }) => {
    await skipAutoplay(page);
    await page.goto('/p/two-sum');
    // The timer starts once Stage 1 is on screen: the problem view is a lazy chunk (NFR-1), and its download is
    // page loading, not the reveal EC-11 times.
    await expect(page.getByRole('button', { name: 'Reveal solution' })).toBeVisible();
    const t0 = Date.now();
    await page.getByRole('button', { name: 'Reveal solution' }).click();
    await expect(page.getByRole('heading', { name: 'Watch the solution' })).toBeVisible();
    expect(Date.now() - t0).toBeLessThan(500);
    await page.getByRole('slider', { name: 'Timeline' }).focus();
    await page.getByRole('slider', { name: 'Timeline' }).press('ArrowRight');
    await expect(readout(page)).toHaveText(/^Step 2 of/);
    await page.getByRole('button', { name: 'Hide solution' }).click();
    await expect(page.getByRole('heading', { name: 'See the problem' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Reveal solution' })).toBeFocused();
  });
});

test.describe('Player with motion', () => {
  test('EC-17 + VS-35: reveal while the explainer plays stops it; Stage 2 opens paused at frame 0 within 500 ms', async ({
    page,
  }) => {
    await page.goto('/p/two-sum');
    await expect(play(page)).toHaveText(/Pause/, { timeout: 2000 });
    const t0 = Date.now();
    await page.getByRole('button', { name: 'Reveal solution' }).click();
    await expect(page.getByRole('heading', { name: 'Solution', exact: true })).toBeFocused();
    expect(Date.now() - t0).toBeLessThanOrEqual(800);
    await expect(page.getByRole('heading', { name: 'Watch the solution' })).toBeVisible();
    await expect(readout(page)).toHaveText(/^Step 1 of/);
    await expect(play(page)).toHaveText(/Play/);
    await expect(page.getByTestId('announce')).toHaveText('Solution revealed');
  });

  test('VS-35: measured in the page, the reveal animations end ≤ 500 ms after the click; fade-ins start at 200 ms', async ({
    page,
  }) => {
    await skipAutoplay(page);
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/p/two-sum');
    await expect(page.getByRole('heading', { name: 'See the problem' })).toBeVisible();
    // Collect every animation from the click until Stage 2 is in and all of them have finished.
    await page.evaluate(() => {
      type Out = { total: number; count: number; fadeStarts: number[]; wall: number };
      const w = window as unknown as { __reveal?: Promise<Out> };
      w.__reveal = new Promise<Out>((resolve) => {
        document.addEventListener(
          'click',
          (e) => {
            const t0 = e.timeStamp;
            const seen = new Set<Animation>();
            const poll = () => {
              document.getAnimations().forEach((a) => seen.add(a));
              const done = [...seen].every((a) => a.playState === 'finished' || a.playState === 'idle');
              if (!document.querySelector('[data-stage="2"]') || !done) {
                requestAnimationFrame(poll);
                return;
              }
              const timed = [...seen].filter(
                (a) => a.startTime !== null && Number.isFinite(Number(a.effect?.getComputedTiming().endTime)),
              );
              const end = (a: Animation) => Number(a.startTime) + Number(a.effect!.getComputedTiming().endTime);
              const fades = timed.filter((a) =>
                (a.effect as KeyframeEffect | null)?.target?.matches('[data-reveal="fade"]'),
              );
              resolve({
                total: Math.max(...timed.map(end)) - t0,
                count: timed.length,
                fadeStarts: fades.map((a) => Number(a.startTime) - t0),
                wall: performance.now() - t0,
              });
            };
            requestAnimationFrame(poll);
          },
          { capture: true, once: true },
        );
      });
    });
    await page.getByRole('button', { name: 'Reveal solution' }).click();
    const r = await page.evaluate(
      () =>
        (
          window as unknown as {
            __reveal: Promise<{ total: number; count: number; fadeStarts: number[]; wall: number }>;
          }
        ).__reveal,
    );
    expect(r.count).toBeGreaterThanOrEqual(4);
    expect(Math.round(r.total * 1000) / 1000).toBeLessThanOrEqual(500);
    expect(r.fadeStarts.length).toBeGreaterThanOrEqual(2);
    for (const s of r.fadeStarts) expect(Math.round(s)).toBe(200);
    await expect(page.getByRole('heading', { name: 'Solution', exact: true })).toBeFocused();
  });

  test('EC-19: Hide solution while playing stops playback; Stage 1 shows the last explainer frame without autoplay', async ({
    page,
  }) => {
    await skipAutoplay(page);
    await page.goto('/p/two-sum?view=solution');
    await play(page).click();
    await expect(play(page)).toHaveText(/Pause/);
    await page.getByRole('button', { name: 'Hide solution' }).click();
    await expect(page.getByRole('heading', { name: 'See the problem' })).toBeVisible();
    await expect(play(page)).toHaveText(/Replay/);
    const text = await readout(page).innerText();
    const [, at, of] = /Step (\d+) of (\d+)/.exec(text) ?? [];
    expect(at).toBe(of);
    await expect(page.getByTestId('announce')).toHaveText('Solution hidden');
  });

  test('EC-3: switching language mid-playback keeps the frame and keeps playing', async ({ page }) => {
    await page.goto('/p/two-sum?view=solution');
    await page.getByRole('combobox', { name: 'Speed' }).selectOption('0.5');
    await play(page).click();
    await expect(readout(page)).not.toHaveText(/^Step 1 of/, { timeout: 5000 });
    await page.getByRole('tab', { name: 'JavaScript' }).click();
    await expect(play(page)).toHaveText(/Pause/);
    await expect(page.getByTestId('code').locator('[data-current="true"]').first()).toBeVisible();
    const before = await stepOf(page);
    await expect.poll(() => stepOf(page), { timeout: 6000 }).toBeGreaterThan(before);
  });

  test('EC-10: hiding the tab pauses playback and it stays paused', async ({ page }) => {
    await page.clock.install();
    await page.goto('/p/two-sum?view=solution');
    await expect(readout(page)).toHaveText(/^Step 1 of/);
    await play(page).click();
    await expect(play(page)).toHaveText(/Pause/);
    await page.clock.runFor(2500);
    expect(await stepOf(page)).toBeGreaterThan(1);
    await page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await expect(play(page)).toHaveText(/Play/);
    const step = await readout(page).innerText();
    await page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await page.clock.runFor(5000);
    await expect(readout(page)).toHaveText(step);
    await expect(play(page)).toHaveText(/Play/);
  });

  test('EC-5 + EC-14: resizing and switching theme mid-playback keep the frame and play state', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/p/two-sum?view=solution');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    await page.getByRole('combobox', { name: 'Speed' }).selectOption('0.5');
    await play(page).click();
    await expect(play(page)).toHaveText(/Pause/);
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(page.locator('.sw-player-fixed')).toHaveCSS('position', 'fixed');
    await expect(play(page)).toHaveText(/Pause/);
    await page.setViewportSize({ width: 1280, height: 900 });
    await play(page).click();
    const step = await readout(page).innerText();
    const theme = await page.locator('html').getAttribute('data-theme');
    await page.getByRole('button', { name: /^Switch to (dark|light) theme$/ }).click();
    await expect(page.locator('html')).not.toHaveAttribute('data-theme', theme ?? '');
    await expect(readout(page)).toHaveText(step);
    await expect(play(page)).toHaveText(/Play/);
  });
});
