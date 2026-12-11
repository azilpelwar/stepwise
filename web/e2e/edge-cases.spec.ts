import { expect, test, type Page } from '@playwright/test';
import { encodeInput, PROBLEMS, prepare, solutionUrl } from './problems';

/**
 * S25 edge cases across all 13 problems against the real API (SPEC.md EC-*):
 * - Phone player (VS-61): at 375px the fixed Stage 2 bar shows the whole Play / Pause / Replay label (it was squeezed
 *   to 32px and read "Pla"), and nothing on the page ends up under the bar.
 * - EC-2: malformed deep-link parameters fall back on every problem.
 * - EC-5: a `link` overlay is re-measured when the viewport changes mid-frame.
 * - EC-7: every empty input §9 allows runs as a short trace (init … return) in both stages.
 * - EC-8: each §9 guarantee shows its specific message and does not run.
 * - EC-21: a problem without watchOut has three chapters and three markers, and still 6+ frames (FR-14).
 */

const readout = (page: Page) => page.getByTestId('readout').first();

async function frameCount(page: Page): Promise<number> {
  await expect(readout(page)).toHaveText(/^Step \d+ of \d+/);
  return Number(/of (\d+)/.exec(await readout(page).innerText())![1]);
}

test.use({ reducedMotion: 'reduce' });

test.describe('VS-61 phone player at 375px', () => {
  /** The Play button of the fixed bar: its label is not clipped and no other control covers it. */
  async function playFits(page: Page): Promise<string[]> {
    return page.evaluate(() => {
      const bar = document.querySelector('.sw-player-fixed');
      if (!bar) return ['no fixed player'];
      const play = bar.querySelector<HTMLElement>('[data-testid="play"]')!;
      const out: string[] = [];
      const label = play.textContent ?? '';
      if (play.scrollWidth > play.clientWidth + 1)
        out.push(`"${label}" clipped: ${play.scrollWidth} > ${play.clientWidth}`);
      const r = play.getBoundingClientRect();
      for (const el of bar.querySelectorAll<HTMLElement>('.sw-pbtns > *')) {
        if (el === play) continue;
        const o = el.getBoundingClientRect();
        if (o.left < r.right - 1 && o.right > r.left + 1 && o.top < r.bottom - 1 && o.bottom > r.top + 1)
          out.push(`"${label}" overlaps ${el.getAttribute('aria-label') ?? el.className}`);
      }
      return out;
    });
  }

  for (const p of PROBLEMS) {
    test(`${p.slug}: Play, Pause and Replay are whole, and the page content clears the bar`, async ({ page }) => {
      await page.setViewportSize({ width: 375, height: 740 });
      await prepare(page, 'light', p.slug);
      await page.goto(`/p/${p.slug}?view=solution`);
      await expect(page.getByRole('heading', { name: 'Watch the solution' })).toBeVisible();
      const play = page.locator('.sw-player-fixed [data-testid="play"]');
      await expect(play).toHaveText('Play');
      const bad = await playFits(page);
      await play.click();
      await expect(play).toHaveText('Pause');
      bad.push(...(await playFits(page)));
      await page.getByRole('button', { name: 'Jump to end' }).click();
      await expect(play).toHaveText('Replay');
      bad.push(...(await playFits(page)));

      // Scrolled to the bottom, the last content of the page sits above the fixed bar.
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      const under = await page.evaluate(() => {
        const bar = document.querySelector('.sw-player-fixed')!;
        const top = bar.getBoundingClientRect().top;
        let lowest = 0;
        for (const el of document.querySelectorAll<HTMLElement>('.sw-page *')) {
          if (bar.contains(el) || getComputedStyle(el).position === 'fixed') continue;
          const r = el.getBoundingClientRect();
          if (r.height > 0 && r.width > 0) lowest = Math.max(lowest, r.bottom);
        }
        return lowest - top;
      });
      expect(bad).toEqual([]);
      expect(under, 'page content ends under the fixed player').toBeLessThanOrEqual(0);
    });
  }
});

test.describe('EC-2 malformed deep links', () => {
  for (const p of PROBLEMS) {
    test(`${p.slug}: bad view, approach, lang, ex, frame and in fall back without a crash`, async ({ page }) => {
      await prepare(page, 'light', p.slug);
      await page.goto(`/p/${p.slug}?view=solution&approach=nope&lang=cobol&ex=9&frame=-3&in=%25%25%25`);
      await expect(page.getByRole('heading', { name: 'Watch the solution' })).toBeVisible();
      await expect(page.getByTestId('problem-bar')).toContainText('Example 1');
      await expect(page.getByText('The shared input could not be loaded.')).toBeVisible();
      await expect(readout(page)).toHaveText(/^Step 1 of \d+/);
      // The default approach and Python (no stored language).
      await expect(page.getByRole('tab', { name: 'Python' })).toHaveAttribute('aria-selected', 'true');
    });
  }
});

test.describe('EC-5 link overlay on resize', () => {
  test('two-sum hash map: the "found" link is redrawn to the cells after 1280 → 390 → 1280', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await prepare(page, 'light', 'two-sum');
    await page.goto(solutionUrl('two-sum', 'hash-map'));
    await expect(page.getByRole('heading', { name: 'Watch the solution' })).toBeVisible();
    const total = await frameCount(page);
    const link = page.getByTestId('effect-links').locator('path');
    for (let k = 1; k < total && (await link.count()) === 0; k++) await page.keyboard.press('ArrowRight');
    await expect(link.first()).toBeAttached();
    const step = await readout(page).innerText();

    /** The link's path, and whether its end dot touches an element or its anchor (the name under a cell). */
    const probe = () =>
      page.evaluate(() => {
        const svg = document.querySelector('[data-testid="effect-links"]')!;
        const dot = svg.querySelector('circle')!.getBoundingClientRect();
        const cx = dot.left + dot.width / 2;
        const cy = dot.top + dot.height / 2;
        const near = [
          ...document.querySelectorAll(
            '[data-testid="viz-card"] [data-viz-el], [data-testid="viz-card"] [data-viz-anchor]',
          ),
        ].some((el) => {
          const r = el.getBoundingClientRect();
          return cx >= r.left - 12 && cx <= r.right + 12 && cy >= r.top - 12 && cy <= r.bottom + 12;
        });
        return { d: svg.querySelector('path')!.getAttribute('d'), near };
      });
    const wide = await probe();
    expect(wide.near).toBe(true);
    await page.setViewportSize({ width: 390, height: 844 });
    await expect.poll(async () => (await probe()).d).not.toBe(wide.d);
    expect((await probe()).near).toBe(true);
    await page.setViewportSize({ width: 1280, height: 900 });
    await expect.poll(async () => (await probe()).d).toBe(wide.d);
    // Frame and play state kept.
    await expect(readout(page)).toHaveText(step);
    await expect(page.getByTestId('play').first()).toHaveText('Play');
  });
});

const EMPTY: [slug: string, input: Record<string, unknown>][] = [
  ['valid-parentheses', { s: '' }],
  ['longest-substring-without-repeating-characters', { s: '' }],
  ['reverse-linked-list', { head: [] }],
  ['invert-binary-tree', { root: [] }],
  ['course-schedule', { numCourses: 1, prerequisites: [] }],
  ['longest-common-subsequence', { text1: '', text2: '' }],
];

test.describe('EC-7 empty inputs', () => {
  for (const [slug, input] of EMPTY) {
    test(`${slug} ${JSON.stringify(input)}: short init → return trace on every approach, explainer in Stage 1`, async ({
      page,
    }) => {
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await prepare(page, 'light', slug);
      const p = PROBLEMS.find((x) => x.slug === slug)!;
      for (const a of p.approaches) {
        await page.goto(solutionUrl(slug, a.key, input));
        await expect(page.getByRole('heading', { name: 'Watch the solution' })).toBeVisible();
        await expect(page.getByTestId('problem-bar')).toContainText('Custom');
        const n = await frameCount(page);
        expect(n, `${a.key} frames`).toBeGreaterThanOrEqual(2);
        expect(n, `${a.key} frames`).toBeLessThanOrEqual(12);
        await expect(page.locator('[data-testid="code"] [data-current="true"]').first()).toBeVisible();
        await page.getByRole('button', { name: 'Jump to end' }).click();
        await expect(readout(page)).toHaveText(new RegExp(`^Step ${n} of ${n}`));
        await expect(page.locator('[data-testid="code"] [data-current="true"]').first()).toContainText('return');
        await expect(page.getByTestId('narration').first()).not.toBeEmpty();
      }
      await page.goto(`/p/${slug}?view=problem&in=${encodeInput(input)}`);
      await expect(page.getByTestId('viz-card')).toContainText('Custom input');
      await expect(page.getByText('The shared input could not be loaded.')).toHaveCount(0);
      const n = await frameCount(page);
      expect(n).toBeGreaterThanOrEqual(6);
      expect(n).toBeLessThanOrEqual(20);
      expect(errors).toEqual([]);
    });
  }
});

test.describe('EC-8 broken guarantees', () => {
  const cases: {
    slug: string;
    fill: (panel: ReturnType<Page['getByTestId']>) => Promise<void>;
    message: string;
  }[] = [
    {
      slug: 'valid-parentheses',
      fill: (panel) => panel.getByRole('textbox', { name: 's' }).fill('(a)'),
      message: 'Use only the characters ( ) [ ] { }',
    },
    {
      slug: 'search-in-rotated-sorted-array',
      fill: async (panel) => {
        await panel.getByRole('textbox', { name: 'nums' }).fill('1, 3, 2');
        await panel.getByRole('textbox', { name: 'target' }).fill('3');
      },
      message: 'Values must be distinct and form a sorted list rotated once',
    },
    {
      slug: 'course-schedule',
      fill: async (panel) => {
        await panel.getByLabel('prerequisites row 1, first').fill('1');
        await panel.getByLabel('prerequisites row 1, second').fill('1');
      },
      message: 'A course cannot be its own prerequisite.',
    },
    {
      slug: 'course-schedule',
      fill: async (panel) => {
        await panel.getByLabel('prerequisites row 2, first').fill('1');
        await panel.getByLabel('prerequisites row 2, second').fill('0');
      },
      message: 'Each prerequisite pair may appear only once.',
    },
    {
      slug: 'merge-intervals',
      fill: async (panel) => {
        await panel.getByLabel('intervals row 1, first').fill('9');
        await panel.getByLabel('intervals row 1, second').fill('3');
      },
      message: 'Each interval must start before or at its end.',
    },
    {
      slug: 'top-k-frequent-elements',
      fill: async (panel) => {
        await panel.getByRole('textbox', { name: 'nums' }).fill('1, 1, 2, 2, 3');
        await panel.getByRole('textbox', { name: 'k' }).fill('1');
      },
      message: 'The top k values must be clear: no tie at position k',
    },
  ];
  for (const c of cases) {
    test(`${c.slug}: "${c.message}" and no run`, async ({ page }) => {
      await prepare(page, 'light', c.slug);
      await page.goto(`/p/${c.slug}?view=solution`);
      await expect(page.getByRole('heading', { name: 'Watch the solution' })).toBeVisible();
      const before = await readout(page).innerText();
      const panel = page.getByTestId('input-panel');
      await panel.getByRole('button', { name: 'Custom' }).click();
      await c.fill(panel);
      await panel.getByRole('button', { name: 'Run' }).click();
      await expect(panel.getByRole('alert').filter({ hasText: c.message })).toBeVisible();
      await expect(page.getByTestId('problem-bar')).toContainText('Example 1');
      await expect(readout(page)).toHaveText(before);
    });
  }
});

test.describe('EC-21 problem without watchOut', () => {
  for (const p of PROBLEMS) {
    test(`${p.slug}: three chapters, three markers, 6+ frames`, async ({ page }) => {
      // The slug link loads by slug, then by id after the move to /p/<id> (D-057): change every detail answer.
      await page.route('**/api/problems/*', async (route) => {
        const res = await route.fetch({ headers: { ...route.request().headers(), 'if-none-match': '' } });
        const body = { ...(await res.json()), watchOut: null };
        await route.fulfill({ response: res, json: body });
      });
      await prepare(page, 'light', p.slug);
      await page.goto(`/p/${p.slug}?view=problem`);
      await expect(page.getByRole('button', { name: 'Jump to Answer' })).toBeVisible();
      for (const c of ['Input', 'Goal', 'Answer'])
        await expect(page.getByRole('button', { name: `Jump to ${c}` })).toHaveCount(1);
      await expect(page.getByRole('button', { name: 'Jump to Watch out' })).toHaveCount(0);
      const n = await frameCount(page);
      expect(n).toBeGreaterThanOrEqual(6);
      expect(n).toBeLessThanOrEqual(20);
      await page.getByRole('button', { name: 'Jump to end' }).click();
      await expect(readout(page)).toHaveText(new RegExp(`^Step ${n} of ${n}`));
      await expect(page.getByTestId('narration').first()).not.toBeEmpty();
    });
  }
});
