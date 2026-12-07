import { expect, test, type Locator, type Page } from '@playwright/test';
import { PROBLEMS, prepare } from '../problems';

/**
 * EN-27 visual regression on Example 1, light and dark, for all 13 problems: the explainer's last frame, then for
 * each approach solution frame 0, the first key moment and the last frame. Each shot is the visualization card
 * (stage, narration, player bar) at 1280 × 900, reduced motion, CSS animations disabled, web fonts loaded, no
 * focus ring or hover. Baselines: web/e2e/__screenshots__/<platform>/<slug>/<theme>/<shot>.png
 * (`npm --prefix web run visual:update` rewrites them; review the PNG diff before committing).
 */

const readout = (page: Page) => page.getByTestId('readout').first();
const viz = (page: Page) => page.getByTestId('viz-card');

/** Stable picture: fonts in, no focus ring, no hover, nothing mid-transition. */
async function settle(page: Page) {
  await page.evaluate(async () => {
    // The sticky top bar would be painted over the card once Playwright scrolls the card into view.
    if (!document.getElementById('en27-static-header')) {
      const style = document.createElement('style');
      style.id = 'en27-static-header';
      style.textContent = 'header.sticky { position: static !important; }';
      document.head.appendChild(style);
    }
    (document.activeElement as HTMLElement | null)?.blur?.();
    await document.fonts.ready;
  });
  await page.mouse.move(0, 0);
}

async function snap(page: Page, card: Locator, name: string[]) {
  await settle(page);
  await expect(card).toHaveScreenshot(name, {
    animations: 'disabled',
    caret: 'hide',
    scale: 'css',
  });
}

async function frameTotal(page: Page): Promise<{ at: number; total: number }> {
  const text = await readout(page).innerText();
  const m = /Step (\d+) of (\d+)/.exec(text);
  expect(m, text).not.toBeNull();
  return { at: Number(m![1]), total: Number(m![2]) };
}

async function toEnd(page: Page) {
  await page.keyboard.press('End');
  await expect(readout(page)).toHaveText(/^Step (\d+) of \1\b/);
}

async function toStart(page: Page) {
  await page.keyboard.press('Home');
  await expect(readout(page)).toHaveText(/^Step 1 of /);
}

async function toFirstKeyMoment(page: Page) {
  await toStart(page);
  await page
    .getByTestId('player')
    .first()
    .getByRole('button', { name: /^Jump to (?!start$|end$)/ })
    .first()
    .click();
  const { at } = await frameTotal(page);
  expect(at).toBeGreaterThan(1);
}

test.use({ reducedMotion: 'reduce', viewport: { width: 1280, height: 900 } });

for (const p of PROBLEMS) {
  for (const theme of ['light', 'dark'] as const) {
    test(`EN-27 ${p.slug} · ${theme}: explainer last frame; per approach frame 0, first key moment, last frame`, async ({
      page,
    }) => {
      await prepare(page, theme, p.slug);
      await page.goto(`/p/${p.slug}?view=problem`);
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
      await expect(page.getByRole('heading', { name: 'See the problem' })).toBeVisible();
      await toEnd(page);
      await snap(page, viz(page), [p.slug, theme, `explainer-last.png`]);

      await page.goto(`/p/${p.slug}?view=solution&approach=${p.approaches[0]!.key}`);
      await expect(page.getByRole('heading', { name: 'Watch the solution' })).toBeVisible();
      await expect(page.getByTestId('problem-bar')).toContainText('Example 1');
      for (const a of p.approaches) {
        const button = page.getByRole('group', { name: 'Approach' }).getByRole('button', { name: a.name, exact: true });
        await button.click();
        await expect(button).toHaveAttribute('aria-pressed', 'true');
        await toStart(page);
        await snap(page, viz(page), [p.slug, theme, `${a.key}-frame0.png`]);
        await toFirstKeyMoment(page);
        await snap(page, viz(page), [p.slug, theme, `${a.key}-key1.png`]);
        await toEnd(page);
        await snap(page, viz(page), [p.slug, theme, `${a.key}-last.png`]);
      }
    });
  }
}
