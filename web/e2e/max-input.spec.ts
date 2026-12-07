import { expect, test, type Page } from '@playwright/test';
import { PROBLEMS, prepare, solutionUrl } from './problems';

/**
 * EC-6 / VS-55 for all 13 problems: the largest custom input §9 allows (e2e/problems.ts), every approach, frames
 * sampled from the first to the last.
 * - 1024 px: no horizontal page scroll, nothing sticks out of the visualization card, and no panel scrolls sideways.
 * - 375 px: no horizontal page scroll; only ArrayView, StringView, GridView, PairGridView and DPTableView (their scroll
 *   boxes carry `data-may-scroll`) may scroll inside their panel, and they keep the active element in view. Any
 *   other box that actually scrolls sideways (a recursion tree, a linked list, …) is a failure.
 */

const SAMPLES = 16;
const readout = (page: Page) => page.getByTestId('readout').first();

async function frames(page: Page): Promise<number> {
  const m = /Step 1 of (\d+)/.exec(await readout(page).innerText());
  expect(m).not.toBeNull();
  return Number(m![1]);
}

/** Problems found on the current frame at the given width, as readable strings. */
function probe(page: Page, wide: boolean): Promise<string[]> {
  return page.evaluate((desktop) => {
    const out: string[] = [];
    const doc = document.documentElement;
    if (doc.scrollWidth > doc.clientWidth) out.push(`page scrolls ${doc.scrollWidth - doc.clientWidth}px`);
    const card = document.querySelector('[data-testid="viz-card"]');
    if (!card) return ['no viz card'];
    const right = card.getBoundingClientRect().right;
    // Panels that scroll inside themselves (ArrayView, StringView, PairGridView, the tree boxes, …).
    const scrollers = [...card.querySelectorAll<HTMLElement>('*')].filter((el) =>
      ['auto', 'scroll'].includes(getComputedStyle(el).overflowX),
    );
    for (const el of card.querySelectorAll('*')) {
      // A panel's own scroll box clips its content (allowed under 640 px, checked separately below).
      if (el.closest('.sw-player-fixed') || scrollers.some((b) => b !== el && b.contains(el))) continue;
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.right > right + 1) {
        out.push(
          `${el.tagName.toLowerCase()}.${String((el as HTMLElement).className)} sticks out ${r.right - right}px`,
        );
        break;
      }
    }
    for (const box of scrollers) {
      if (box.scrollWidth <= box.clientWidth + 1) continue;
      if (desktop) {
        out.push(
          `${box.tagName.toLowerCase()}.${String(box.className)} scrolls sideways by ${box.scrollWidth - box.clientWidth}px`,
        );
        continue;
      }
      // VS-55 names the views that may scroll under 640 px; they must keep the active element in view.
      if (!box.hasAttribute('data-may-scroll')) {
        out.push(
          `${box.tagName.toLowerCase()}.${String(box.className)} scrolls sideways by ${box.scrollWidth - box.clientWidth}px (VS-55 allows only the array, string, grid, pair-grid and DP views)`,
        );
        continue;
      }
      const active = box.querySelector('[data-state="active"], [data-state="compare"]');
      if (!active) continue;
      const a = active.getBoundingClientRect();
      const b = box.getBoundingClientRect();
      if (a.right < b.left + 1 || a.left > b.right - 1) out.push('active element scrolled out of its panel');
    }
    return out;
  }, wide);
}

test.use({ reducedMotion: 'reduce' });

for (const p of PROBLEMS) {
  test(`EC-6 / VS-55 ${p.slug}: the maximum input fits at 1024 px and stays usable at 375 px`, async ({ page }) => {
    test.setTimeout(120_000);
    await prepare(page, 'light', p.slug);
    const bad: string[] = [];
    for (const width of [1024, 375]) {
      await page.setViewportSize({ width, height: 800 });
      for (const a of p.approaches) {
        await page.goto(solutionUrl(p.slug, a.key, p.maxInput));
        await expect(page.getByRole('heading', { name: 'Watch the solution' })).toBeVisible();
        // The app ran the input as given (an invalid one falls back to Example 1 with a notice).
        await expect(page.getByTestId('problem-bar')).toContainText('Custom');
        const total = await frames(page);
        const step = Math.max(1, Math.floor(total / SAMPLES));
        let at = 1;
        while (true) {
          for (const issue of await probe(page, width >= 1024))
            bad.push(`${width}px · ${a.key} · step ${at}/${total}: ${issue}`);
          if (at === total) break;
          const next = Math.min(total, at + step);
          for (; at < next; at++) await page.keyboard.press('ArrowRight');
          await expect(readout(page)).toHaveText(new RegExp(`^Step ${at} of ${total}`));
        }
      }
    }
    expect(bad).toEqual([]);
  });
}
