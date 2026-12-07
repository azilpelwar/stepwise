import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

// Reduced motion: axe measures contrast mid-animation otherwise (page fade-in, 300 ms theme transition).
test.use({ reducedMotion: 'reduce' });

const SHOTS = '../.harness/screenshots';

interface ListItem {
  slug: string;
  lcNumber: number;
  title: string;
  difficulty: string;
  pattern: string;
  approachCount: number;
  scenarioTitle: string;
}

async function expectAxeClean(page: Page) {
  const results = await new AxeBuilder({ page }).analyze();
  const serious = results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  expect(serious, JSON.stringify(serious, null, 2)).toEqual([]);
}

const twoSumRow = (page: Page) => page.getByRole('link', { name: /^#1\s*Two Sum/ });

test.describe('Catalogue (FR-3 to FR-6, FR-50)', () => {
  let problems: ListItem[];

  test.beforeAll(async ({ request }) => {
    const res = await request.get('/api/problems');
    expect(res.status()).toBe(200);
    problems = (await res.json()) as ListItem[];
    expect(problems.some((p) => p.slug === 'two-sum')).toBe(true);
  });

  test('main flow: header, rows from the real API, bookmark, search, open a problem; axe; screenshot', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1, name: 'Problems' })).toBeVisible();
    await expect(page.getByText('13 interview problems, explained step by step.')).toBeVisible();
    await expect(page.getByTestId('progress')).toHaveText(`0 of ${problems.length} viewed`);
    await expect(page.getByRole('link', { name: 'Start with Two Sum' })).toHaveAttribute('href', '/p/two-sum');

    const section = page.getByRole('region', { name: 'Arrays & Hashing' });
    await expect(section.getByRole('heading', { level: 2, name: 'Arrays & Hashing' })).toBeVisible();
    const row = twoSumRow(page);
    const twoSum = problems.find((p) => p.slug === 'two-sum')!;
    await expect(row).toHaveAttribute('href', '/p/two-sum');
    await expect(row).toContainText(twoSum.scenarioTitle);
    await expect(row).toContainText(`${twoSum.approachCount} approach`);
    await expect(row).toContainText(/easy/i);

    const bookmark = page.getByRole('button', { name: 'Bookmark Two Sum' });
    await expect(bookmark).toHaveAttribute('aria-pressed', 'false');
    await bookmark.click();
    await expect(bookmark).toHaveAttribute('aria-pressed', 'true');
    expect(await page.evaluate(() => localStorage.getItem('stepwise.bookmarks'))).toBe('["two-sum"]');

    await expectAxeClean(page);
    await page.mouse.move(0, 0);
    await page.screenshot({ path: `${SHOTS}/catalogue.png`, fullPage: true });

    // Bookmarks persist across reloads and drive the status filter.
    await page.reload();
    await expect(page.getByRole('button', { name: 'Bookmark Two Sum' })).toHaveAttribute('aria-pressed', 'true');
    await page.getByRole('group', { name: 'Status' }).getByRole('button', { name: 'Bookmarked' }).click();
    await expect(page).toHaveURL('/?status=bookmarked');
    await expect(twoSumRow(page)).toBeVisible();

    // Search by number, then by a title that matches nothing.
    const box = page.getByRole('searchbox', { name: 'Search' });
    await box.fill('  1 ');
    await expect(page).toHaveURL('/?q=1&status=bookmarked');
    await expect(twoSumRow(page)).toBeVisible();
    await box.fill('no such problem');
    await expect(page.getByText('No problems match these filters')).toBeVisible();
    await expectAxeClean(page);
    await page.getByRole('button', { name: 'Clear filters' }).click();
    await expect(page).toHaveURL('/');
    await expect(box).toHaveValue('');

    await twoSumRow(page).click();
    await expect(page).toHaveURL('/p/two-sum');
  });

  test('"Continue" names the last opened problem and the viewed count reads stepwise.viewed', async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('stepwise.lastOpened', 'two-sum');
      localStorage.setItem('stepwise.viewed', JSON.stringify(['two-sum', 'not-a-real-problem']));
    });
    await page.goto('/');
    const cont = page.getByRole('link', { name: 'Continue', exact: true });
    await expect(cont).toHaveAttribute('href', '/p/two-sum');
    await expect(cont).toHaveAccessibleDescription('Last opened: Two Sum');
    await expect(page.getByTestId('progress')).toHaveText(`1 of ${problems.length} viewed`);
    await expect(twoSumRow(page)).toContainText('Viewed');
    await page.getByRole('group', { name: 'Status' }).getByRole('button', { name: 'Not viewed' }).click();
    // Only the viewed problem leaves the list (more problems are available since S12).
    await expect(twoSumRow(page)).toHaveCount(0);
    await expect(page.getByRole('link', { name: /^#20\s*Valid Parentheses/ })).toBeVisible();
  });

  test('URL filters: valid values apply, unknown values are ignored', async ({ page }) => {
    await page.goto('/?difficulty=hard');
    await expect(page.getByText('No problems match these filters')).toBeVisible();
    await page.goto('/?difficulty=extreme&pattern=nope&status=whatever&q=');
    await expect(twoSumRow(page)).toBeVisible();
    await expect(page.getByRole('combobox', { name: 'Pattern' })).toHaveValue('all');
    await page.goto('/?pattern=arrays-hashing&difficulty=easy');
    await expect(page.getByRole('combobox', { name: 'Pattern' })).toHaveValue('arrays-hashing');
    await expect(twoSumRow(page)).toBeVisible();
  });

  test('FR-4 on all 13 problems: pattern select lists §8.1 patterns with problems; filters combine with AND', async ({
    page,
    request,
  }) => {
    const patterns = (await (await request.get('/api/patterns')).json()) as { slug: string; name: string }[];
    const rows = page.getByRole('link', { name: /^#\d+\s/ });
    const titlesOf = (list: ListItem[]) => list.map((p) => p.title).sort();
    const shownTitles = async () =>
      (await rows.allInnerTexts()).map((t) => problems.find((p) => t.includes(p.title))?.title ?? t).sort();

    await page.goto('/');
    await expect(rows).toHaveCount(problems.length);
    const select = page.getByRole('combobox', { name: 'Pattern' });
    // All + every pattern that has problems, in §8.1 order (the API's order).
    await expect(select.locator('option')).toHaveText(['All patterns', ...patterns.map((p) => p.name)], {
      useInnerText: true,
    });

    // A pattern with two problems of different difficulties, so AND with a difficulty narrows it.
    const pattern = patterns.find((pt) => {
      const diffs = new Set(problems.filter((p) => p.pattern === pt.slug).map((p) => p.difficulty));
      return diffs.size > 1;
    })!;
    expect(pattern, 'a pattern mixing difficulties').toBeTruthy();
    const inPattern = problems.filter((p) => p.pattern === pattern.slug);
    await select.selectOption(pattern.slug);
    await expect(page).toHaveURL(`/?pattern=${pattern.slug}`);
    await expect(rows).toHaveCount(inPattern.length);
    expect(await shownTitles()).toEqual(titlesOf(inPattern));

    const difficulty = inPattern[0]!.difficulty;
    const both = inPattern.filter((p) => p.difficulty === difficulty);
    await page
      .getByRole('group', { name: 'Difficulty' })
      .getByRole('button', { name: difficulty[0]!.toUpperCase() + difficulty.slice(1), exact: true })
      .click();
    await expect(rows).toHaveCount(both.length);
    expect(await shownTitles()).toEqual(titlesOf(both));
    expect(new URL(page.url()).searchParams.get('difficulty')).toBe(difficulty);

    // Search is case-insensitive on the title and exact on the LeetCode number, across all patterns.
    await page.goto('/?q=%20%20BINARY%20tree%20');
    await expect(rows).toHaveCount(1);
    await expect(rows.first()).toContainText('Invert Binary Tree');
    await page.goto('/?q=1143');
    await expect(rows).toHaveCount(1);
    await expect(rows.first()).toContainText('Longest Common Subsequence');
  });

  test('dark theme passes axe; screenshot', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('theme', 'dark'));
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect(twoSumRow(page)).toBeVisible();
    await expectAxeClean(page);
    await page.screenshot({ path: `${SHOTS}/catalogue-dark.png`, fullPage: true });
  });

  test('375px wide: bottom nav, no horizontal scroll, axe clean; screenshot', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto('/');
    await expect(twoSumRow(page)).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'Main mobile' })).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'Main', exact: true })).toBeHidden();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
    await expectAxeClean(page);
    await page.screenshot({ path: `${SHOTS}/catalogue-375.png`, fullPage: true });
  });

  test('loading: skeleton rows while the real /api/problems is slow, then the rows (FR-6)', async ({ page }) => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    // The real API answers, but only once the skeleton was seen and at least ~1 s has passed.
    await page.route('**/api/problems', async (route) => {
      await Promise.all([gate, new Promise((r) => setTimeout(r, 1000))]);
      await route.continue();
    });
    await page.goto('/');
    await expect(page.getByRole('status', { name: 'Loading problems' })).toBeVisible();
    await expect(twoSumRow(page)).toHaveCount(0);
    release();
    await expect(twoSumRow(page)).toBeVisible();
    await expect(page.getByRole('status', { name: 'Loading problems' })).toHaveCount(0);
  });

  test('1280px wide: search, pattern and both chip groups share one row (FR-4); screenshot', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/');
    await expect(twoSumRow(page)).toBeVisible();
    const filters = page.getByRole('region', { name: 'Filters' });
    const boxes = await Promise.all(
      [
        filters.getByRole('searchbox', { name: 'Search' }),
        filters.getByRole('combobox', { name: 'Pattern' }),
        filters.getByRole('group', { name: 'Difficulty' }),
        filters.getByRole('group', { name: 'Status' }),
      ].map((l) => l.boundingBox()),
    );
    const tops = boxes.map((b) => b!.y);
    for (const y of tops) expect(Math.abs(y - tops[0]!), `tops ${tops.join(', ')}`).toBeLessThanOrEqual(4);
    // Each chip group stays on one line too.
    for (const g of boxes.slice(2)) expect(g!.height).toBeLessThan(48);
    await page.mouse.move(0, 0);
    await page.screenshot({ path: `${SHOTS}/catalogue-1280.png`, fullPage: true });
  });

  test('API failure shows the message and "Try again" recovers (FR-6, EC-13)', async ({ page }) => {
    await page.route('**/api/problems', (route) =>
      route.fulfill({
        status: 503,
        contentType: 'application/json',
        body: JSON.stringify({ error: 'starting', message: 'Content is still loading' }),
      }),
    );
    await page.goto('/');
    // The app retries once (main.tsx), then shows the API message.
    await expect(page.getByRole('alert')).toContainText('Content is still loading', { timeout: 15_000 });
    await expectAxeClean(page);
    await page.unroute('**/api/problems');
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(twoSumRow(page)).toBeVisible();
    await expect(page.getByRole('alert')).toHaveCount(0);
  });

  test('works without localStorage (FR-51, EC-12)', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.addInitScript(() => {
      const boom = () => {
        throw new DOMException('blocked', 'SecurityError');
      };
      Storage.prototype.getItem = boom;
      Storage.prototype.setItem = boom;
      Storage.prototype.removeItem = boom;
    });
    await page.goto('/');
    await expect(page.getByTestId('progress')).toHaveText(`0 of ${problems.length} viewed`);
    const bookmark = page.getByRole('button', { name: 'Bookmark Two Sum' });
    await bookmark.click();
    await expect(bookmark).toHaveAttribute('aria-pressed', 'true');
    const html = page.locator('html');
    const before = await html.getAttribute('data-theme');
    expect(before === 'light' || before === 'dark').toBe(true);
    const after = before === 'dark' ? 'light' : 'dark';
    await page
      .getByRole('navigation', { name: 'Main' })
      .getByRole('button', { name: `Switch to ${after} theme` })
      .click();
    await expect(html).toHaveAttribute('data-theme', after);
    await expect(page.getByRole('alert')).toHaveCount(0);
    expect(errors).toEqual([]);
  });
});
