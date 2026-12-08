import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, test, type Page } from '@playwright/test';

/**
 * AC-9 / VS-60 per D-024: the production Two Sum page against docs/design/prototype-two-sum.html at 1280 × 800 and
 * 390 × 844, light and dark, reduced motion, on four Example 1 states:
 *   explainer last frame · hash map frame 0 · hash map "Found the pair" · brute force last frame.
 * Two checks per state: computed styles of matched elements (type, colours, radii, cell size) must be equal, and a
 * pixel diff of the visualization card (YIQ colour distance, threshold 0.1, as pixelmatch) is recorded against
 * D-024's 0.05 and must stay under the measured ceiling below (AC9_MAX_DIFF_RATIO set: that value instead); size
 * differences count as differing pixels. The prototype's Google Fonts are routed
 * to the self-hosted files, in this test only. Images and numbers go to .harness/screenshots/ac9/ for the human
 * sign-off D-024 requires; AC-9 / VS-60 stay `partial` until then.
 */

const MAX_RATIO = Number(process.env.AC9_MAX_DIFF_RATIO ?? '0.05');
/**
 * Measured ceilings (2026-12-07, after the AC-9 alignment; measured max + ~0.005). These are the failing limits: the
 * card must not drift back towards the old offsets. Spec-driven text stays in the picture (D-024 masks nothing):
 * panel labels keep their case ("nums" vs "NUMS", VS-50) and the counter says "OPERATIONS" (VS-27).
 * - 1280, every state: max 0.0113 (explainer last frame; the narration sentence differs from the prototype's).
 * - 390, Stage 1 (explainer): max 0.0181.
 * - 390, Stage 2 (solution): max 0.0677, above D-024's 0.05 because of one region only, the player bar. VS-61 fixes
 *   the phone player to the bottom of the viewport, so it is a one-row bar (131 px: seven controls, speed, step
 *   count, timeline); the prototype's player sits in the card and wraps to three rows (178–189 px). The card is
 *   47–57 px shorter and those rows count as differing pixels; ~90% of the differing pixels are in the player rows.
 *   Above the player the card differs by 0.0060–0.0077.
 * - 390, both stages: VS-51's 15px cell values on phones (spec over prototype, D-034; the prototype keeps 17px) are
 *   are included. Re-measured in the final run (make visual): 390 Stage 1 0.0180–0.0182, Stage 2 0.0608–0.0662,
 *   1280 0.0041–0.0113, all under the ceilings below.
 * - CR-5 (2026-12-08) adds the player's "?" help button after the step count; re-measured in the pinned image: 1280
 *   0.0048–0.0133, 390 Stage 1 0.0198–0.0201, Stage 2 0.0606–0.0669, still under the ceilings below.
 * A ratio above D-024's 0.05 is recorded as meetsD024 = false in report-<width>-<theme>.json (one file per test, so
 * parallel workers never overwrite each other) and keeps AC-9 / VS-60 `partial`.
 */
function ceiling(width: number, state: State): number {
  if (width === 1280) return 0.016;
  return state === 'explainer-last' ? 0.023 : 0.073;
}

/**
 * Where the spec overrides the prototype (VS-61), the app's value is fixed instead of compared: VS-51 / D-034 make
 * array cell values 15px below 640px, while the prototype keeps 17px.
 */
function specValue(width: number, name: string, prop: string): string | null {
  if (width < 640 && name === 'array cell' && prop === 'font-size') return '15px';
  return null;
}
const PROTOTYPE = fileURLToPath(new URL('../../../docs/design/prototype-two-sum.html', import.meta.url));
const FONTS = fileURLToPath(new URL('../../node_modules/@fontsource/', import.meta.url));
const OUT = fileURLToPath(new URL('../../../.harness/screenshots/ac9/', import.meta.url));
const PROTO_URL = '/__ac9/prototype-two-sum.html';

type State = 'explainer-last' | 'hash-map-frame0' | 'hash-map-found' | 'brute-force-last';
const STATES: State[] = ['explainer-last', 'hash-map-frame0', 'hash-map-found', 'brute-force-last'];

/** Prototype element ↔ app element, and the properties that must match. */
const MATCHES: { name: string; proto: string; app: string; props: string[] }[] = [
  {
    name: 'viz card',
    proto: '#viz',
    app: '[data-testid="viz-card"]',
    props: ['background-color', 'border-top-color', 'border-top-left-radius'],
  },
  {
    name: 'card heading',
    proto: '#vh',
    app: '[data-testid="viz-card"] h2',
    props: ['font-family', 'font-size', 'font-weight', 'color'],
  },
  {
    name: 'array cell',
    proto: '#arr .cell',
    app: '[data-testid="viz-card"] .viz-cell',
    props: ['width', 'height', 'border-top-left-radius', 'font-family', 'font-size', 'font-weight'],
  },
  {
    name: 'target badge value',
    proto: '#badge b',
    app: '[data-testid="viz-card"] .viz-badge b',
    props: ['font-family', 'font-size', 'font-weight', 'color'],
  },
  {
    name: 'narration',
    proto: '#narr',
    app: '[data-testid="narration"]',
    props: ['font-size', 'color'],
  },
  {
    name: 'play button',
    proto: '#playb',
    app: '[data-testid="play"]',
    props: ['background-color', 'color', 'border-top-left-radius', 'font-size', 'font-weight'],
  },
];

async function routePrototype(page: Page) {
  await page.route(`**${PROTO_URL}`, (route) =>
    route.fulfill({ contentType: 'text/html', body: readFileSync(PROTOTYPE, 'utf8') }),
  );
  await page.route('https://fonts.googleapis.com/**', (route) => {
    const face = (family: string, dir: string, w: number) =>
      `@font-face{font-family:'${family}';font-weight:${w};font-style:normal;font-display:block;` +
      `src:url(/__ac9/fonts/${dir}/files/${dir}-latin-${w}-normal.woff2) format('woff2')}`;
    route.fulfill({
      contentType: 'text/css',
      body: [400, 500]
        .flatMap((w) => [face('Inter', 'inter', w), face('JetBrains Mono', 'jetbrains-mono', w)])
        .join('\n'),
    });
  });
  await page.route('https://fonts.gstatic.com/**', (route) => route.abort());
  await page.route('**/__ac9/fonts/**', (route) => {
    const rel = new URL(route.request().url()).pathname.replace('/__ac9/fonts/', '');
    route.fulfill({ contentType: 'font/woff2', body: readFileSync(`${FONTS}${rel}`) });
  });
}

async function settle(page: Page, card: string) {
  await page.evaluate(async (card) => {
    const style = document.createElement('style');
    // Sticky top bars are not part of the card. On phones the app pins its player bar to the viewport, pins the
    // solution card's "Show a hint / Reveal solution" bar (spec §3.2) and shows the bottom nav (VS-61, design system);
    // the prototype keeps the player in the card and has neither bar. For a like-for-like picture of the card, the
    // player and the solution bar go back in flow (the solution bar then sits in its own card, outside the viz card)
    // and the bottom nav is hidden.
    style.textContent =
      'header, .top { position: static !important; } .sw-player-fixed { position: static !important; } ' +
      '.sw-lockbtns { position: static !important; } .fixed.bottom-0 { display: none !important; }';
    document.head.appendChild(style);
    (document.activeElement as HTMLElement | null)?.blur?.();
    await document.fonts.ready;
    // The card's sub-pixel offset on the page comes from the content above it (not compared) and changes the
    // anti-aliasing of every edge in the shot. Both cards are moved to a whole pixel so only the card itself counts.
    const el = document.querySelector<HTMLElement>(card);
    if (el) {
      const top = el.getBoundingClientRect().top + window.scrollY;
      el.style.position = 'relative';
      el.style.top = `${Math.ceil(top) - top}px`;
    }
  }, card);
  await page.mouse.move(0, 0);
  // Fonts loaded, then two frames: the style and layout changes above are painted before the shot.
  await page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise<void>((ok) => requestAnimationFrame(() => requestAnimationFrame(() => ok())));
  });
}

/** Drives the prototype to a state (its own keyboard shortcuts and buttons). */
async function protoState(page: Page, state: State) {
  if (state === 'explainer-last') {
    await page.keyboard.press('End');
    return;
  }
  await page.locator('#reveal').click();
  await expect(page.locator('body')).not.toHaveClass(/\bs1\b/);
  if (state === 'brute-force-last') {
    await page.locator('#appr button[data-k="brute-force"]').click();
    await page.keyboard.press('End');
    return;
  }
  await page.keyboard.press('Home');
  if (state === 'hash-map-found') await page.keyboard.press('Shift+ArrowRight');
}

async function appState(page: Page, state: State) {
  if (state === 'explainer-last') {
    await page.goto('/p/two-sum?view=problem');
    await expect(page.getByRole('heading', { name: 'See the problem' })).toBeVisible();
    await page.keyboard.press('End');
    return;
  }
  await page.goto(`/p/two-sum?view=solution&approach=${state === 'brute-force-last' ? 'brute-force' : 'hash-map'}`);
  await expect(page.getByRole('heading', { name: 'Watch the solution' })).toBeVisible();
  if (state === 'brute-force-last') {
    await page.keyboard.press('End');
    return;
  }
  await page.keyboard.press('Home');
  if (state === 'hash-map-found')
    await page.getByTestId('player').first().getByRole('button', { name: 'Jump to Found the pair' }).first().click();
}

function readStyles(page: Page, side: 'proto' | 'app') {
  return page.evaluate(
    ({ matches, side }) =>
      Object.fromEntries(
        matches.map((m) => {
          const el = document.querySelector(side === 'proto' ? m.proto : m.app);
          if (!el) return [m.name, null];
          const cs = getComputedStyle(el);
          // Font stacks: only the family actually used (the first) is compared; fallbacks may differ.
          const value = (p: string) =>
            p === 'font-family' ? cs.fontFamily.split(',')[0]!.trim().replace(/"/g, '') : cs.getPropertyValue(p);
          return [m.name, Object.fromEntries(m.props.map((p) => [p, value(p)]))];
        }),
      ),
    { matches: MATCHES, side },
  );
}

/** pixelmatch's YIQ distance with threshold 0.1, run in the browser on two PNGs; sizes may differ. */
async function pixelDiff(page: Page, a: Buffer, b: Buffer): Promise<{ ratio: number; diff: Buffer; size: string }> {
  const res = await page.evaluate(
    async ({ a, b }) => {
      const load = (src: string) =>
        new Promise<HTMLImageElement>((ok, fail) => {
          const img = new Image();
          img.onload = () => ok(img);
          img.onerror = fail;
          img.src = src;
        });
      const [ia, ib] = await Promise.all([load(a), load(b)]);
      const w = Math.max(ia.width, ib.width);
      const h = Math.max(ia.height, ib.height);
      const data = (img: HTMLImageElement) => {
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        const x = c.getContext('2d')!;
        x.drawImage(img, 0, 0);
        return x.getImageData(0, 0, w, h).data;
      };
      const da = data(ia);
      const db = data(ib);
      const out = document.createElement('canvas');
      out.width = w;
      out.height = h;
      const ox = out.getContext('2d')!;
      const od = ox.createImageData(w, h);
      const maxDelta = 35215 * 0.1 * 0.1;
      const blend = (c: number, al: number) => 255 + (c - 255) * al;
      let diff = 0;
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
          const k = (y * w + x) * 4;
          const inA = x < ia.width && y < ia.height;
          const inB = x < ib.width && y < ib.height;
          let delta = Infinity;
          if (inA && inB) {
            const aa = da[k + 3]! / 255;
            const ab = db[k + 3]! / 255;
            const r1 = blend(da[k]!, aa),
              g1 = blend(da[k + 1]!, aa),
              b1 = blend(da[k + 2]!, aa);
            const r2 = blend(db[k]!, ab),
              g2 = blend(db[k + 1]!, ab),
              b2 = blend(db[k + 2]!, ab);
            const yy = (r1 - r2) * 0.29889531 + (g1 - g2) * 0.58662247 + (b1 - b2) * 0.11448223;
            const ii = (r1 - r2) * 0.59597799 - (g1 - g2) * 0.2741761 - (b1 - b2) * 0.32180189;
            const qq = (r1 - r2) * 0.21147017 - (g1 - g2) * 0.52261711 + (b1 - b2) * 0.31114694;
            delta = 0.5053 * yy * yy + 0.299 * ii * ii + 0.1957 * qq * qq;
          }
          const bad = delta > maxDelta;
          if (bad) diff++;
          od.data[k] = bad ? 255 : 230;
          od.data[k + 1] = bad ? 0 : 230;
          od.data[k + 2] = bad ? 0 : 230;
          od.data[k + 3] = 255;
        }
      ox.putImageData(od, 0, 0);
      return {
        ratio: diff / (w * h),
        diff: out.toDataURL('image/png'),
        size: `${ia.width}×${ia.height} vs ${ib.width}×${ib.height}`,
      };
    },
    { a: `data:image/png;base64,${a.toString('base64')}`, b: `data:image/png;base64,${b.toString('base64')}` },
  );
  return { ratio: res.ratio, size: res.size, diff: Buffer.from(res.diff.split(',')[1]!, 'base64') };
}

test.use({ reducedMotion: 'reduce' });

for (const vp of [
  { width: 1280, height: 800 },
  { width: 390, height: 844 },
]) {
  for (const theme of ['light', 'dark'] as const) {
    test(`AC-9 Two Sum vs the prototype at ${vp.width} · ${theme}: matched styles equal, viz card diff recorded (D-024 ${MAX_RATIO})`, async ({
      browser,
    }) => {
      test.setTimeout(120_000);
      const ctx = await browser.newContext({
        viewport: vp,
        reducedMotion: 'reduce',
        colorScheme: theme,
        baseURL: test.info().project.use.baseURL,
      });
      await ctx.addInitScript((t) => {
        localStorage.setItem('theme', t);
        localStorage.setItem('stepwise.explainerPlayed', JSON.stringify(['two-sum']));
      }, theme);
      const proto = await ctx.newPage();
      const app = await ctx.newPage();
      await routePrototype(proto);
      const failures: string[] = [];
      const rows: Record<string, unknown> = {};
      // Every matched element group must be compared in at least one state, or the style check proves nothing.
      const compared = new Set<string>();
      mkdirSync(OUT, { recursive: true });
      // The old merged report (read-merge-write from parallel workers) is replaced by one file per test.
      rmSync(`${OUT}report.json`, { force: true });
      for (const state of STATES) {
        await proto.goto(PROTO_URL);
        await expect(proto.locator('#viz')).toBeVisible();
        await protoState(proto, state);
        await appState(app, state);
        await settle(proto, '#viz');
        await settle(app, '[data-testid="viz-card"]');

        const ps = await readStyles(proto, 'proto');
        const as = await readStyles(app, 'app');
        const styleDiffs: string[] = [];
        for (const m of MATCHES) {
          const p = ps[m.name] as Record<string, string> | null;
          const a = as[m.name] as Record<string, string> | null;
          if (!p || !a) continue; // not on screen in this state for one of them; checked after the loop
          compared.add(m.name);
          for (const prop of m.props) {
            const spec = specValue(vp.width, m.name, prop);
            if (spec !== null) {
              if (a[prop] !== spec) styleDiffs.push(`${m.name} ${prop}: spec ${spec} · app ${a[prop]}`);
            } else if (p[prop] !== a[prop]) styleDiffs.push(`${m.name} ${prop}: prototype ${p[prop]} · app ${a[prop]}`);
          }
        }

        const tag = `${vp.width}-${theme}-${state}`;
        const pi = await proto.locator('#viz').screenshot({ animations: 'disabled', caret: 'hide' });
        const ai = await app.getByTestId('viz-card').screenshot({ animations: 'disabled', caret: 'hide' });
        const { ratio, diff, size } = await pixelDiff(app, pi, ai);
        writeFileSync(`${OUT}${tag}-prototype.png`, pi);
        writeFileSync(`${OUT}${tag}-app.png`, ai);
        writeFileSync(`${OUT}${tag}-diff.png`, diff);
        rows[state] = {
          ratio: Math.round(ratio * 10000) / 10000,
          meetsD024: ratio <= MAX_RATIO,
          size,
          styleDiffs,
        };
        const limit = process.env.AC9_MAX_DIFF_RATIO ? MAX_RATIO : ceiling(vp.width, state);
        if (ratio > limit) failures.push(`${tag}: viz card diff ${ratio.toFixed(4)} > ${limit} (${size})`);
        for (const d of styleDiffs) failures.push(`${tag}: ${d}`);
      }
      for (const m of MATCHES)
        if (!compared.has(m.name))
          failures.push(`${vp.width}-${theme}: "${m.name}" was never compared (missing in every state)`);
      writeFileSync(
        `${OUT}report-${vp.width}-${theme}.json`,
        JSON.stringify({ [`${vp.width}-${theme}`]: { ...rows, compared: [...compared] } }, null, 2),
      );
      await ctx.close();
      expect(failures).toEqual([]);
    });
  }
}
