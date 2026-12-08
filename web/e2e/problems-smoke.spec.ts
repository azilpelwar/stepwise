import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';

/**
 * Smoke test of every registered problem on the real Problem screen against the real API (FR-7..FR-42, NFR-2,
 * NFR-3, §7.5, §9): the explainer plays and steps through every frame without console errors, reveal, every
 * approach steps to its last frame, language switch, custom input (one valid, one invalid with the §9 message
 * where the spec gives one), axe in light, dark and at 375px, no horizontal scroll at 375 (and on every frame of every
 * approach at 1024 and 375). Screenshots go to
 * .harness/screenshots/problems/<slug>-{stage1,keymoment,keymoment-dark,390}.png.
 */

const SHOTS = '../.harness/screenshots/problems';

type Custom = {
  valid: Record<string, string>;
  /** Text in the problem bar after the valid run. */
  validBar: string;
  invalid: Record<string, string>;
  /** Field-error text (exact §9 text where SPEC.md gives one); '' skips the invalid run (an editor that can't make one). */
  message: string;
  /** Buttons pressed before the valid run (the grid editor's cell toggles). */
  clicks?: string[];
  /** Failure path for an editor that can't make an invalid input (run on the custom-input panel after the valid run). */
  failure?: (panel: Locator) => Promise<void>;
};

type Case = { slug: string; title: RegExp; approaches: string[]; defaultApproach: string; custom: Custom };

const CASES: Case[] = [
  {
    slug: 'two-sum',
    title: /Two Sum/,
    approaches: ['Brute force', 'Hash map'],
    defaultApproach: 'Hash map',
    custom: {
      valid: { nums: '5, 9, 14, 20', target: '23' },
      validBar: 'Custom · nums = [5, 9, 14, 20], target = 23 → [1, 2]',
      invalid: { nums: '1, 2, 3, 4', target: '5' },
      message: 'Input must have exactly one pair that adds up to the target',
    },
  },
  {
    slug: 'valid-parentheses',
    title: /Valid Parentheses/,
    approaches: ['Remove pairs', 'Stack'],
    defaultApproach: 'Stack',
    custom: {
      valid: { s: '{[()]}' },
      validBar: 'Custom · s = "{[()]}" → true',
      invalid: { s: '(a)' },
      message: 'Use only the characters ( ) [ ] { }',
    },
  },
  {
    slug: 'best-time-to-buy-and-sell-stock',
    title: /Best Time to Buy and Sell Stock/,
    approaches: ['Brute force', 'One pass'],
    defaultApproach: 'One pass',
    custom: {
      valid: { prices: '6, 2, 8, 4, 9, 3' },
      validBar: 'Custom · prices = [6, 2, 8, 4, 9, 3] → 7',
      invalid: { prices: '5, 100' },
      message: 'Each price must be between 0 and 99.',
    },
  },
  {
    slug: 'search-in-rotated-sorted-array',
    title: /Search in Rotated Sorted Array/,
    approaches: ['Linear scan', 'Binary search'],
    defaultApproach: 'Binary search',
    custom: {
      valid: { nums: '6, 8, 9, 1, 3, 4', target: '1' },
      validBar: 'Custom · nums = [6, 8, 9, 1, 3, 4], target = 1 → 3',
      invalid: { nums: '3, 1, 2, 0', target: '1' },
      message: 'Values must be distinct and form a sorted list rotated once',
    },
  },
  {
    slug: 'reverse-linked-list',
    title: /Reverse Linked List/,
    approaches: ['Iterative', 'Recursive'],
    defaultApproach: 'Iterative',
    custom: {
      valid: { head: '5, 6, 7' },
      validBar: 'Custom · head = [5, 6, 7] → [7, 6, 5]',
      invalid: { head: '1, 2, 3, 4, 5, 6, 7, 8, 9' },
      message: 'Use 0 to 8 numbers.',
    },
  },
  {
    slug: 'climbing-stairs',
    title: /Climbing Stairs/,
    approaches: ['Recursion', 'Memoization', 'Bottom-up'],
    defaultApproach: 'Bottom-up',
    custom: {
      valid: { n: '5' },
      validBar: 'Custom · n = 5 → 8',
      invalid: { n: '9' },
      message: 'n must be a whole number from 1 to 8.',
    },
  },
  {
    slug: 'longest-substring-without-repeating-characters',
    title: /Longest Substring Without Repeating Characters/,
    approaches: ['Window with a set', 'Window with jumps'],
    defaultApproach: 'Window with jumps',
    custom: {
      valid: { s: 'qrrstq' },
      validBar: 'Custom · s = "qrrstq" → 4',
      invalid: { s: 'Abc' },
      message: 'Use only lowercase letters a to z.',
    },
  },
  {
    slug: 'invert-binary-tree',
    title: /Invert Binary Tree/,
    approaches: ['Recursive DFS', 'Level by level with a queue'],
    defaultApproach: 'Recursive DFS',
    custom: {
      valid: { root: '8, 3, 9, 1, 5' },
      validBar: 'Custom · root = [8, 3, 9, 1, 5] → [8, 9, 3, null, null, 5, 1]',
      invalid: { root: '4, 2, 7, 100' },
      message: 'Each value must be between 0 and 99.',
    },
  },
  {
    slug: 'longest-common-subsequence',
    title: /Longest Common Subsequence/,
    approaches: ['2-D table', 'Two rows'],
    defaultApproach: '2-D table',
    custom: {
      valid: { text1: 'stone', text2: 'tune' },
      validBar: 'Custom · text1 = "stone", text2 = "tune" → 3',
      invalid: { text1: 'stone1', text2: 'tune' },
      message: 'Use only lowercase letters a to z.',
    },
  },
  {
    slug: 'merge-intervals',
    title: /Merge Intervals/,
    approaches: ['Sort and sweep', 'Event count'],
    defaultApproach: 'Sort and sweep',
    custom: {
      valid: { 'intervals row 1, first': '1', 'intervals row 1, second': '11' },
      validBar:
        'Custom · intervals = [[1, 11], [14, 16], [10, 12], [15, 17], [18, 19]] → [[1, 12], [14, 17], [18, 19]]',
      invalid: { 'intervals row 1, first': '12', 'intervals row 1, second': '11' },
      message: 'Each interval must start before or at its end.',
    },
  },
  {
    slug: 'top-k-frequent-elements',
    title: /Top K Frequent Elements/,
    approaches: ['Min-heap of size k', 'Bucket sort'],
    defaultApproach: 'Bucket sort',
    custom: {
      valid: { nums: '6, 6, 6, 4, 4, 9', k: '2' },
      validBar: 'Custom · nums = [6, 6, 6, 4, 4, 9], k = 2 → [6, 4]',
      invalid: { nums: '6, 6, 4, 4, 9', k: '1' },
      message: 'The top k values must be clear: no tie at position k',
    },
  },
  {
    slug: 'number-of-islands',
    title: /Number of Islands/,
    approaches: ['Depth-first flood fill', 'Breadth-first flood fill'],
    defaultApproach: 'Depth-first flood fill',
    custom: {
      // The grid editor only makes valid grids (0/1 toggles, 1–8 steppers), so there is no invalid run.
      valid: {},
      clicks: ['Row 2, column 3: water'],
      validBar: 'Custom · grid = ["11001", "10100", "00010", "01100"] → 5',
      invalid: {},
      message: '',
      // Failure path: the row stepper stops at 8 rows (§9 limit): "Add a row" is disabled and a 9th row can't be added.
      failure: async (panel) => {
        const add = panel.getByRole('button', { name: 'Add a row' });
        for (let k = 4; k < 8; k++) await add.click();
        await expect(panel.getByText('Rows 8', { exact: true })).toBeVisible();
        await expect(add).toBeDisabled();
        await add.click({ force: true });
        await expect(panel.getByText('Rows 8', { exact: true })).toBeVisible();
        await expect(panel.getByRole('button', { name: /^Row 9, column 1/ })).toHaveCount(0);
      },
    },
  },
  {
    slug: 'course-schedule',
    title: /Course Schedule/,
    approaches: ["Kahn's BFS", 'DFS cycle check'],
    defaultApproach: "Kahn's BFS",
    custom: {
      valid: { 'prerequisites row 1, first': '0', 'prerequisites row 1, second': '3' },
      validBar: 'Custom · numCourses = 4, prerequisites = [[0, 3], [3, 0], [2, 1], [2, 3]] → false',
      invalid: { 'prerequisites row 1, first': '1', 'prerequisites row 1, second': '1' },
      message: 'A course cannot be its own prerequisite.',
    },
  },
];

async function expectAxeClean(page: Page) {
  const results = await new AxeBuilder({ page }).analyze();
  const serious = results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  expect(serious, JSON.stringify(serious, null, 2)).toEqual([]);
}

async function noHorizontalScroll(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
}

/** Nothing inside the visualization card sticks out past its right edge (the card clips, so page scroll misses it). */
async function vizFitsCard(page: Page) {
  const out = await page.evaluate(() => {
    const card = document.querySelector('[data-testid="viz-card"]');
    if (!card) return ['no viz card'];
    const right = card.getBoundingClientRect().right;
    return [...card.querySelectorAll('*')]
      .filter((el) => !el.closest('.sw-player-fixed') && el.getBoundingClientRect().right > right + 1)
      .map((el) => `${el.tagName.toLowerCase()}.${String((el as HTMLElement).className?.toString() ?? '')}`)
      .slice(0, 5);
  });
  expect(out).toEqual([]);
}

/** At phone width the complexity table stacks: no sideways scroll, every row's why text visible, full width, below. */
async function complexityStacks(page: Page) {
  const region = page.getByRole('region', { name: 'Complexity table' });
  await expect(region).toBeVisible();
  expect(await region.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  const rows = region.locator('tbody tr');
  const n = await rows.count();
  expect(n).toBeGreaterThan(0);
  for (let k = 0; k < n; k++) {
    const cells = rows.nth(k).locator('td');
    const time = (await cells.nth(1).boundingBox())!;
    const why = (await cells.nth(3).boundingBox())!;
    expect(why.height).toBeGreaterThan(0);
    expect(why.y).toBeGreaterThanOrEqual(time.y + time.height - 1);
    expect(why.width).toBeGreaterThan(250);
  }
}

/** Console errors and uncaught exceptions while the test runs. */
function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error' && !m.location().url.endsWith('/favicon.ico'))
      errors.push(`${m.text()} @ ${m.location().url}`);
  });
  page.on('pageerror', (e) => errors.push(e.message));
  return errors;
}

const readout = (page: Page) => page.getByTestId('readout').first();
const play = (page: Page) => page.getByTestId('play').first();

/** Steps with → from the current frame to the last one, so every frame renders; returns the frame count. */
async function stepToEnd(page: Page): Promise<number> {
  const text = await readout(page).innerText();
  const m = /Step (\d+) of (\d+)/.exec(text);
  expect(m, text).not.toBeNull();
  const total = Number(m![2]);
  for (let k = Number(m![1]); k < total; k++) await page.keyboard.press('ArrowRight');
  await expect(readout(page)).toHaveText(new RegExp(`^Step ${total} of ${total}`));
  return total;
}

/** The first key moment of the current approach (first "Jump to …" marker of the moments player). */
async function toFirstKeyMoment(page: Page) {
  await page.keyboard.press('Home');
  await page
    .getByTestId('player')
    .first()
    .getByRole('button', { name: /^Jump to (?!start$|end$)/ })
    .first()
    .click();
  await expect(page.getByTestId('narration')).toBeVisible();
}

/** Full-page screenshot from the top; the sticky top bar would otherwise be painted mid-page. */
async function shot(page: Page, name: string, toBottom = false) {
  await page.addStyleTag({ content: 'header.sticky { position: static !important; }' });
  // At phone width the fixed bars sit at the bottom of the viewport: scroll there so they end the page image.
  await page.evaluate((b) => window.scrollTo(0, b ? document.documentElement.scrollHeight : 0), toBottom);
  await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true });
}

async function prepare(page: Page, theme: 'light' | 'dark', slug: string, played = true) {
  await page.addInitScript(
    ([t, s, p]) => {
      if (!localStorage.getItem('theme')) localStorage.setItem('theme', t);
      if (p) localStorage.setItem('stepwise.explainerPlayed', JSON.stringify([s]));
    },
    [theme, slug, played] as const,
  );
}

for (const c of CASES) {
  test.describe(`Problem smoke: ${c.slug}`, () => {
    test('explainer autoplays and steps through, reveal, every approach to its last frame, language, custom input', async ({
      page,
    }) => {
      const errors = watchErrors(page);
      await prepare(page, 'light', c.slug, false);
      await page.setViewportSize({ width: 1280, height: 900 });
      await page.goto(`/p/${c.slug}`);
      await expect(page.getByRole('heading', { level: 1, name: c.title })).toBeVisible();
      await expect(page.getByRole('heading', { name: 'See the problem' })).toBeVisible();

      // FR-16: the explainer autoplays, then every explainer frame renders.
      await expect(play(page)).toHaveText(/Pause/, { timeout: 2000 });
      await play(page).click();
      await page.keyboard.press('Home');
      await stepToEnd(page);
      await expect(page.getByTestId('narration')).not.toBeEmpty();
      // NFR-2: the stage carries a text description.
      const label = await page.locator('[role="img"][aria-label]').first().getAttribute('aria-label');
      expect(label?.length ?? 0).toBeGreaterThan(10);
      // FR-11: each example card has a mini preview of the lead panel.
      for (const k of [1, 2, 3]) await expect(page.getByTestId(`example-${k}`)).toBeVisible();
      expect(await page.locator('.sw-ex .sw-mini').count()).toBeGreaterThan(0);

      // Reveal.
      await page.getByRole('button', { name: 'Reveal solution' }).click();
      await expect(page.getByRole('heading', { name: 'Watch the solution' })).toBeVisible();
      await expect(readout(page)).toHaveText(/^Step 1 of \d+/);

      // Every approach, every frame.
      for (const name of c.approaches) {
        if (c.approaches.length > 1) {
          await page.getByRole('group', { name: 'Approach' }).getByRole('button', { name, exact: true }).click();
          await expect(
            page.getByRole('group', { name: 'Approach' }).getByRole('button', { name, exact: true }),
          ).toHaveAttribute('aria-pressed', 'true');
        }
        await expect(readout(page)).toHaveText(/^Step 1 of/);
        await stepToEnd(page);
        await expect(page.getByTestId('narration')).not.toBeEmpty();
        await page.keyboard.press('Home');
        await page.keyboard.press('End');
        await expect(readout(page)).toHaveText(/^Step (\d+) of \1/);
      }

      // Language switch.
      for (const [tab, word] of [
        ['JavaScript', 'function'],
        ['Python', 'def '],
        ['TypeScript', 'function'],
      ] as const) {
        await page.getByRole('tab', { name: tab }).click();
        await expect(page.getByRole('tab', { name: tab })).toHaveAttribute('aria-selected', 'true');
        await expect(page.getByTestId('code')).toContainText(word);
      }

      // Custom input: invalid shows the message and does not run; valid runs without a scenario.
      const panel = page.getByTestId('input-panel');
      await panel.getByRole('button', { name: 'Custom' }).click();
      if (c.custom.message) {
        for (const [name, value] of Object.entries(c.custom.invalid))
          await panel.getByRole('textbox', { name }).fill(value);
        await panel.getByRole('button', { name: 'Run' }).click();
        await expect(panel.getByRole('alert').first()).toHaveText(c.custom.message);
        await expect(page.getByTestId('problem-bar')).toContainText('Example 1');
      }
      for (const [name, value] of Object.entries(c.custom.valid))
        await panel.getByRole('textbox', { name }).fill(value);
      for (const name of c.custom.clicks ?? []) await panel.getByRole('button', { name }).click();
      await panel.getByRole('button', { name: 'Run' }).click();
      await expect(page.getByTestId('problem-bar')).toContainText(c.custom.validBar);
      await expect(readout(page)).toHaveText(/^Step 1 of/);
      await stepToEnd(page);
      if (c.custom.failure) await c.custom.failure(panel);

      expect(errors).toEqual([]);
    });

    test.describe('views', () => {
      test.use({ reducedMotion: 'reduce' });

      test('Stage 1 light and the first key moment light / dark: axe; screenshots', async ({ page }) => {
        const errors = watchErrors(page);
        await prepare(page, 'light', c.slug);
        await page.setViewportSize({ width: 1280, height: 900 });
        await page.goto(`/p/${c.slug}`);
        await expect(page.getByRole('heading', { name: 'See the problem' })).toBeVisible();
        await expectAxeClean(page);
        await shot(page, `${c.slug}-stage1`);

        await page.goto(`/p/${c.slug}?view=solution`);
        await expect(page.getByRole('heading', { name: 'Watch the solution' })).toBeVisible();
        await expect(
          page.getByRole('group', { name: 'Approach' }).getByRole('button', { name: c.defaultApproach, exact: true }),
        ).toHaveAttribute('aria-pressed', 'true');
        await toFirstKeyMoment(page);
        await expectAxeClean(page);
        // FR-7: two header rows at 1280: the title, then the stages with the approach switch and actions on one line.
        const sub = page.locator('.sw-subrow');
        const stagesBox = (await page.getByRole('navigation', { name: 'Stages' }).boundingBox())!;
        const actionsBox = (await page.getByRole('group', { name: 'Approach' }).boundingBox()) ?? stagesBox;
        expect(Math.abs(stagesBox.y + stagesBox.height / 2 - (actionsBox.y + actionsBox.height / 2))).toBeLessThan(4);
        expect((await sub.boundingBox())!.height).toBeLessThan(56);
        await shot(page, `${c.slug}-keymoment`);

        await page.evaluate(() => localStorage.setItem('theme', 'dark'));
        await page.reload();
        await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
        await expect(page.getByRole('heading', { name: 'Watch the solution' })).toBeVisible();
        await toFirstKeyMoment(page);
        await expectAxeClean(page);
        await shot(page, `${c.slug}-keymoment-dark`);

        // Stage 1 dark too.
        await page.goto(`/p/${c.slug}?view=problem`);
        await expect(page.getByRole('heading', { name: 'See the problem' })).toBeVisible();
        await page.keyboard.press('End');
        await expectAxeClean(page);
        expect(errors).toEqual([]);
      });

      test('1024 / 375: no frame of any approach scrolls the page sideways', async ({ page }) => {
        const errors = watchErrors(page);
        await prepare(page, 'light', c.slug);
        const wide: string[] = [];
        for (const width of [1024, 375]) {
          await page.setViewportSize({ width, height: 800 });
          await page.goto(`/p/${c.slug}?view=solution`);
          await expect(page.getByRole('heading', { name: 'Watch the solution' })).toBeVisible();
          for (const name of c.approaches) {
            if (c.approaches.length > 1)
              await page.getByRole('group', { name: 'Approach' }).getByRole('button', { name, exact: true }).click();
            await page.keyboard.press('Home');
            const m = /Step 1 of (\d+)/.exec(await readout(page).innerText());
            expect(m).not.toBeNull();
            const total = Number(m![1]);
            for (let k = 1; k <= total; k++) {
              if (k > 1) await page.keyboard.press('ArrowRight');
              await expect(readout(page)).toHaveText(new RegExp(`^Step ${k} of ${total}`));
              const over = await page.evaluate(
                () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
              );
              if (over > 0) wide.push(`${width}px · ${name} · step ${k}/${total}: ${over}px`);
            }
          }
        }
        expect(wide).toEqual([]);
        expect(errors).toEqual([]);
      });

      test('390 / 375: no horizontal scroll in both stages; axe; screenshot', async ({ page }) => {
        const errors = watchErrors(page);
        await prepare(page, 'light', c.slug);
        await page.setViewportSize({ width: 390, height: 844 });
        await page.goto(`/p/${c.slug}`);
        await expect(page.getByRole('heading', { name: 'See the problem' })).toBeVisible();
        await page.keyboard.press('End');
        await noHorizontalScroll(page);
        await shot(page, `${c.slug}-390`, true);
        await page.setViewportSize({ width: 375, height: 812 });
        await noHorizontalScroll(page);
        await expectAxeClean(page);

        await page.goto(`/p/${c.slug}?view=solution`);
        await expect(page.getByRole('heading', { name: 'Watch the solution' })).toBeVisible();
        await complexityStacks(page);
        for (const name of c.approaches) {
          if (c.approaches.length > 1)
            await page.getByRole('group', { name: 'Approach' }).getByRole('button', { name, exact: true }).click();
          await toFirstKeyMoment(page);
          await noHorizontalScroll(page);
          await vizFitsCard(page);
          await page.keyboard.press('End');
          await noHorizontalScroll(page);
          await vizFitsCard(page);
        }
        await expectAxeClean(page);
        await shot(page, `${c.slug}-390-stage2`, true);
        expect(errors).toEqual([]);
      });
    });
  });
}

test.describe('P08 island labels and ring indices (contrast)', () => {
  test.use({ reducedMotion: 'reduce' });

  for (const theme of ['light', 'dark'] as const) {
    test(`breadth-first frame after island 1 is sealed passes axe in ${theme}`, async ({ page }) => {
      const errors = watchErrors(page);
      await prepare(page, theme, 'number-of-islands');
      await page.setViewportSize({ width: 1280, height: 900 });
      await page.goto('/p/number-of-islands?view=solution');
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
      const bfs = page
        .getByRole('group', { name: 'Approach' })
        .getByRole('button', { name: 'Breadth-first flood fill', exact: true });
      await bfs.click();
      await expect(bfs).toHaveAttribute('aria-pressed', 'true');
      await page.keyboard.press('Home');
      await page
        .getByTestId('player')
        .first()
        .getByRole('button', { name: /^Jump to Island sealed/ })
        .first()
        .click();
      await expect(page.getByTestId('narration')).toContainText('island 1 is sealed');
      // Island 1's cells carry their number and ring index over the tinted fills.
      await expect(page.getByTestId('grid-label').first()).toBeVisible();
      await expect(page.getByTestId('grid-ring').first()).toBeVisible();
      await expectAxeClean(page);
      expect(errors).toEqual([]);
    });
  }
});
