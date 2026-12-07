import { fileURLToPath } from 'node:url';
import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test';
import { PROBLEMS, solutionUrl } from '../problems';

/**
 * NFR-1 per D-029, on the production build (`vite build` + `vite preview`, gzip like nginx) against the real API:
 * - catalogue interactive < 2000 ms and problem first frame < 1500 ms after the API response (performance marks
 *   `catalogue:interactive`, `problem:api-response`, `problem:first-frame`), medians of 5 cold loads on an emulated
 *   mid-range phone: 390 × 844 DPR 3, CPU × 4, 150 ms RTT, 1.6 Mbps down, 750 kbps up;
 * - 60 fps proxy at every maximum input: requestAnimationFrame intervals while the player plays, median ≤ 17.5 ms,
 *   p95 ≤ 25 ms, ≤ 5 % over 25 ms, after an idle calibration.
 * Numbers are written to .harness/perf/nfr1.json. Emulated, not a real phone: the timing rows stay `partial`.
 * Runs with `make perf` (PERF=1), not in `make check`: it needs an idle machine and ~7 minutes. The code-split
 * check is deterministic and runs in `make check` (e2e/build-chunks.spec.ts).
 */

const RUNS = 5;
const OUT = fileURLToPath(new URL('../../../.harness/perf/', import.meta.url));
const results: Record<string, unknown> = {};

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length % 2 ? s[(s.length - 1) / 2]! : (s[s.length / 2 - 1]! + s[s.length / 2]!) / 2;
};
const pct = (xs: number[], p: number) => {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.ceil((p / 100) * s.length) - 1)]!;
};
const round = (n: number) => Math.round(n * 10) / 10;

/** A cold phone: new context (empty cache), CPU and network throttled through CDP. */
async function phone(browser: Browser, slug?: string): Promise<{ context: BrowserContext; page: Page }> {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 3,
    isMobile: true,
    hasTouch: true,
    reducedMotion: 'no-preference',
  });
  if (slug)
    await context.addInitScript((s) => localStorage.setItem('stepwise.explainerPlayed', JSON.stringify([s])), slug);
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
  await cdp.send('Network.emulateNetworkConditions', {
    offline: false,
    latency: 150,
    downloadThroughput: (1.6 * 1024 * 1024) / 8,
    uploadThroughput: (750 * 1024) / 8,
  });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  return { context, page };
}

async function markTime(page: Page, name: string): Promise<number> {
  await page.waitForFunction((n) => performance.getEntriesByName(n, 'mark').length > 0, name, { timeout: 30_000 });
  return page.evaluate((n) => performance.getEntriesByName(n, 'mark')[0]!.startTime, name);
}

test.afterAll(async () => {
  const { mkdirSync, writeFileSync } = await import('node:fs');
  mkdirSync(OUT, { recursive: true });
  writeFileSync(`${OUT}nfr1.json`, JSON.stringify(results, null, 2));
});

test(`catalogue interactive < 2000 ms (median of ${RUNS} cold loads, emulated phone on 4G)`, async ({ browser }) => {
  test.setTimeout(120_000);
  const times: number[] = [];
  for (let k = 0; k < RUNS; k++) {
    const { context, page } = await phone(browser);
    await page.goto('/');
    times.push(await markTime(page, 'catalogue:interactive'));
    await expect(page.getByRole('link', { name: /Two Sum/ }).first()).toBeVisible();
    await context.close();
  }
  results.catalogueInteractive = { runs: times.map(round), median: round(median(times)), budget: 2000 };
  expect(median(times)).toBeLessThan(2000);
});

test(`problem first frame < 1500 ms after the API response, every problem (median of ${RUNS})`, async ({ browser }) => {
  test.setTimeout(600_000);
  const out: Record<string, { runs: number[]; median: number }> = {};
  const over: string[] = [];
  for (const p of PROBLEMS) {
    const times: number[] = [];
    for (let k = 0; k < RUNS; k++) {
      const { context, page } = await phone(browser, p.slug);
      await page.goto(`/p/${p.slug}`);
      const api = await markTime(page, 'problem:api-response');
      const frame = await markTime(page, 'problem:first-frame');
      await expect(page.getByTestId('viz-card')).toBeVisible();
      times.push(frame - api);
      await context.close();
    }
    out[p.slug] = { runs: times.map(round), median: round(median(times)) };
    if (median(times) >= 1500) over.push(`${p.slug}: ${round(median(times))} ms`);
  }
  results.problemFirstFrame = { budget: 1500, ...out };
  expect(over).toEqual([]);
});

test('60 fps proxy: rAF intervals while playing every approach at its maximum input', async ({ browser }) => {
  test.setTimeout(600_000);
  const { context, page } = await phone(browser);
  const cdp = await context.newCDPSession(page);
  // The network does not matter here; keep the CPU at × 4.
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });

  const sample = (ms: number) =>
    page.evaluate(
      (dur) =>
        new Promise<number[]>((resolve) => {
          const d: number[] = [];
          let last = 0;
          const t0 = performance.now();
          const tick = (t: number) => {
            if (last) d.push(t - last);
            last = t;
            if (t - t0 < dur) requestAnimationFrame(tick);
            else resolve(d);
          };
          requestAnimationFrame(tick);
        }),
      ms,
    );
  const stats = (d: number[]) => ({
    frames: d.length,
    median: round(median(d)),
    p95: round(pct(d, 95)),
    over25: round((100 * d.filter((x) => x > 25).length) / d.length),
  });

  await page.goto('/about');
  const idle = stats(await sample(1500));
  const out: Record<string, unknown> = { idle };
  const bad: string[] = [];
  // Without a 60 Hz idle loop the proxy measures nothing.
  expect(idle.median, 'idle calibration').toBeLessThanOrEqual(17.5);

  for (const p of PROBLEMS) {
    for (const a of p.approaches) {
      await page.goto(solutionUrl(p.slug, a.key, p.maxInput));
      await expect(page.getByTestId('problem-bar')).toContainText('Custom');
      const play = page.getByTestId('play').first();
      await play.click();
      const s = stats(await sample(3600));
      await play.click();
      out[`${p.slug}/${a.key}`] = s;
      if (s.median > 17.5 || s.p95 > 25 || s.over25 > 5)
        bad.push(`${p.slug}/${a.key}: median ${s.median} p95 ${s.p95} over25 ${s.over25}%`);
    }
  }
  results.raf = out;
  await context.close();
  expect(bad).toEqual([]);
});
