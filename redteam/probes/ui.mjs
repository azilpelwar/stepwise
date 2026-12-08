// UI against the built web container (nginx, real CSP): EC-2 deep-link fuzzing never crashes (SPEC.md:678),
// FR-49 fallbacks and notice (SPEC.md:171), no injected HTML (NFR-5, SPEC.md:670), external links rel (SPEC.md:670),
// no third-party requests or cookies (NFR-6, SPEC.md:671), no CSP violations.
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';

const b64url = (s) => Buffer.from(s, 'utf8').toString('base64url');
const NOTICE = 'The shared input could not be loaded.';
const XSS = '<img src=x onerror="window.__xss=1"><script>window.__xss=1</script>';

export default async function ui({ check, skip }) {
  const web = process.env.WEB_URL;
  if (!web) return skip('ui', 'WEB_URL not set');
  let chromium;
  try {
    ({ chromium } = createRequire(new URL('../../web/package.json', import.meta.url))('@playwright/test'));
  } catch {
    return skip('ui', 'web/node_modules/@playwright/test not installed (npm --prefix web ci)');
  }
  let channel;
  try {
    if (!existsSync(chromium.executablePath())) channel = 'chrome';
  } catch {
    channel = 'chrome';
  }
  const browser = await chromium.launch({ channel }).catch((e) => null);
  if (!browser) return skip('ui', 'no Chromium or Chrome available');
  const origin = new URL(web).origin;
  const foreign = new Set();
  const cspViolations = [];
  const ctx = await browser.newContext();
  await ctx.addInitScript(() => {
    window.__cspv = [];
    document.addEventListener('securitypolicyviolation', (e) =>
      window.__cspv.push(`${e.violatedDirective} ${e.blockedURI}`),
    );
  });
  ctx.on('request', (r) => {
    const u = r.url();
    if (!u.startsWith('data:') && !u.startsWith('blob:') && new URL(u).origin !== origin) foreign.add(u);
  });

  const visit = async (path) => {
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => {
      if (/Content Security Policy|Refused to/.test(m.text())) cspViolations.push(m.text());
    });
    await page.goto(web + path, { waitUntil: 'networkidle' });
    await page
      .locator('h1')
      .first()
      .waitFor({ timeout: 10_000 })
      .catch(() => undefined);
    const state = await page.evaluate(() => ({
      h1: document.querySelector('h1')?.textContent ?? '',
      text: document.getElementById('root')?.innerText.length ?? 0,
      xss: window.__xss ?? null,
      injected: document.querySelectorAll('img[src="x"], [onerror], #root script').length,
      cspv: window.__cspv,
      body: document.body.innerText,
      links: [...document.querySelectorAll('a[href]')].map((a) => ({ href: a.href, rel: a.rel, target: a.target })),
    }));
    cspViolations.push(...state.cspv);
    return { page, errors, state };
  };

  // EC-2 / FR-49: malformed deep links
  const valid = b64url(JSON.stringify({ nums: [5, 9, 14, 20], target: 23 }));
  const fuzz = [
    ['in=garbage!!', true],
    ['in=' + b64url('not json'), true],
    ['in=' + b64url('[1,2]'), true],
    ['in=' + b64url('null'), true],
    ['in=' + b64url(JSON.stringify({ nums: XSS, target: XSS })), true],
    ['in=' + b64url(JSON.stringify({ nums: [XSS], target: 1 })), true],
    ['in=' + b64url(JSON.stringify({ __proto__: { polluted: 1 }, constructor: { prototype: { x: 1 } } })), true],
    ['in=' + b64url('{"nums":' + '['.repeat(5000) + ']'.repeat(5000) + ',"target":1}'), true],
    ['in=' + 'A'.repeat(100_000), true],
    ['in=' + b64url(JSON.stringify({ nums: Array(100_000).fill(1), target: 2 })), true],
    ['in=' + b64url(JSON.stringify({ nums: [1e308, -1e308], target: NaN })), true],
    ['in=%00', true],
    ['in=' + valid + '&ex=2', false],
    ['in=', false],
    ['frame=-1', false],
    ['frame=1e309', false],
    ['frame=NaN', false],
    ['frame=99999999999999999999', false],
    ['frame=0x10', false],
    ['ex=0', false],
    ['ex=99', false],
    ['ex=-1', false],
    ['ex=%00', false],
    ['ex=1.5', false],
    ['approach=__proto__', false],
    ['approach=' + encodeURIComponent(XSS), false],
    ['lang=constructor', false],
    ['lang=toString', false],
    ['view=' + encodeURIComponent(XSS), false],
    ['view=solution&approach=hasOwnProperty&lang=__proto__&ex=__proto__&frame=__proto__', false],
    ['view=solution&view=problem&ex=1&ex=2', false],
    ['%E0%A4%A=1', false],
    ['view=solution&frame=999999', false],
  ];
  let crashes = 0;
  for (const [q, expectNotice] of fuzz) {
    const { page, errors, state } = await visit(`/p/two-sum?${q}`);
    const label = q.length > 50 ? q.slice(0, 50) + '…' : q;
    const ok = errors.length === 0 && state.text > 0 && /Two Sum/.test(state.h1);
    if (!ok) crashes++;
    check(
      `deep link ${label}`,
      ok,
      'Two Sum renders, no uncaught error',
      `h1="${state.h1}" errors=${errors.length} ${errors[0] ?? ''}`,
      678,
    );
    check(
      `deep link ${label} no injected HTML`,
      state.xss === null && state.injected === 0,
      'no injected elements, __xss unset',
      `xss=${state.xss} injected=${state.injected}`,
      670,
    );
    if (expectNotice)
      check(
        `deep link ${label} notice`,
        state.body.includes(NOTICE),
        NOTICE,
        state.body.includes(NOTICE) ? 'shown' : 'absent',
        171,
      );
    await page.close();
  }
  const polluted = await (async () => {
    const { page } = await visit('/p/two-sum');
    const v = await page.evaluate(() => ({}).polluted ?? {}.x ?? null);
    await page.close();
    return v;
  })();
  check('no prototype pollution from `in`', polluted === null, 'Object.prototype untouched', polluted, 670);

  // EC-1 and odd slugs
  for (const slug of ['nope', '%3Cimg%20src%3Dx%20onerror%3Dwindow.__xss%3D1%3E', 'TWO-SUM']) {
    const { page, errors, state } = await visit(`/p/${slug}`);
    check(
      `/p/${slug.slice(0, 30)} → Not found, no crash`,
      errors.length === 0 && /Not found/i.test(state.h1) && state.xss === null && state.injected === 0,
      'not-found screen, no error, no injection',
      `h1="${state.h1}" errors=${errors.length}`,
      677,
    );
    await page.close();
  }
  // A path that escapes the web root is refused by nginx itself (400) before the app loads: accepted (docs/REDTEAM.md).
  {
    const { page, errors, state } = await visit('/p/..%2F..%2Fabout');
    check(
      '/p/..%2F..%2Fabout → refused or Not found, no leak',
      errors.length === 0 && /Not found|400 Bad Request/i.test(state.h1) && state.xss === null,
      'Not found screen or nginx 400',
      `h1="${state.h1}"`,
      677,
    );
    await page.close();
  }

  // External links rel, on every screen
  for (const path of ['/', '/p/two-sum', '/p/two-sum?view=solution', '/about']) {
    const { page, state } = await visit(path);
    const ext = state.links.filter((l) => new URL(l.href).origin !== origin);
    const bad = ext.filter((l) => !(l.rel.includes('noopener') && l.rel.includes('noreferrer')));
    check(
      `${path} external links rel`,
      bad.length === 0,
      'rel="noopener noreferrer" on every external link',
      `${ext.length} external, ${bad.length} bad ${bad[0]?.href ?? ''}`,
      670,
    );
    await page.close();
  }

  check(
    'no third-party requests',
    foreign.size === 0,
    '0 requests to other origins',
    [...foreign].slice(0, 3).join(' ') || '0',
    671,
  );
  const cookies = await ctx.cookies();
  check('no cookies', cookies.length === 0, '0 cookies', cookies.length, 671);
  check(
    'no CSP violations',
    cspViolations.length === 0,
    '0 violations',
    `${cspViolations.length} ${cspViolations[0] ?? ''}`,
    670,
  );
  check('no crashes across fuzz set', crashes === 0, '0', crashes, 678);
  await browser.close();
}
