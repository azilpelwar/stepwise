// Response headers: helmet on the API, CSP on the web pages (NFR-5, SPEC.md:670; D-019), nosniff, framing,
// no cookies (NFR-6, SPEC.md:671), cache headers on errors (D-026: 404 cacheable like FR-58, 429/5xx no-store).
import { createHash } from 'node:crypto';

const directives = (csp) =>
  Object.fromEntries(
    (csp ?? '')
      .split(';')
      .map((d) => d.trim())
      .filter(Boolean)
      .map((d) => {
        const [k, ...v] = d.split(/\s+/);
        return [k, v];
      }),
  );

export default async function headers({ req, check, skip }) {
  // API (helmet)
  for (const path of ['/api/problems', '/api/problems/two-sum', '/api/problems/nope', '/health']) {
    const r = await req('GET', path);
    check(
      `API ${path} nosniff`,
      r.headers.get('x-content-type-options') === 'nosniff',
      'nosniff',
      r.headers.get('x-content-type-options'),
      670,
    );
    check(`API ${path} no x-powered-by`, !r.headers.get('x-powered-by'), 'absent', r.headers.get('x-powered-by'), 670);
    const csp = directives(r.headers.get('content-security-policy'));
    check(
      `API ${path} CSP frame-ancestors`,
      csp['frame-ancestors']?.join(' ') === "'none'" || csp['frame-ancestors']?.join(' ') === "'self'",
      "frame-ancestors 'none'|'self'",
      r.headers.get('content-security-policy')?.slice(0, 60),
      670,
    );
    check(`API ${path} no cookies`, !r.headers.get('set-cookie'), 'no Set-Cookie', r.headers.get('set-cookie'), 671);
  }
  const nf = await req('GET', '/api/problems/nope');
  check(
    '404 cache-control (D-026)',
    nf.headers.get('cache-control') === 'public, max-age=300',
    'public, max-age=300',
    nf.headers.get('cache-control'),
    221,
  );
  check('404 has no ETag (D-026)', !nf.headers.get('etag'), 'no ETag', nf.headers.get('etag'), 221);
  const h = await req('GET', '/health');
  check(
    '/health not cached (D-026)',
    !/max-age=[1-9]/.test(h.headers.get('cache-control') ?? ''),
    'no positive max-age',
    h.headers.get('cache-control'),
    186,
  );
  const m405 = await req('DELETE', '/api/problems');
  check(
    '405 Allow header',
    /GET/.test(m405.headers.get('allow') ?? ''),
    'Allow: GET, HEAD',
    m405.headers.get('allow'),
    179,
  );

  // Web pages (nginx)
  const web = process.env.WEB_URL;
  if (!web) return skip('web headers', 'WEB_URL not set');
  for (const path of ['/', '/p/two-sum', '/p/two-sum?view=solution&in=%3Cscript%3E', '/about', '/no/such/page']) {
    const res = await fetch(web + path);
    const html = await res.text();
    const raw = res.headers.get('content-security-policy');
    const csp = directives(raw);
    check(`web ${path} CSP present`, !!raw, 'Content-Security-Policy header', raw ? 'present' : 'absent', 670);
    if (!raw) continue;
    const script = csp['script-src'] ?? [];
    check(
      `web ${path} script-src same-origin + hash only`,
      script[0] === "'self'" &&
        script.slice(1).every((s) => /^'sha256-[A-Za-z0-9+/=]+'$/.test(s)) &&
        !script.includes("'unsafe-inline'"),
      "'self' 'sha256-…'",
      script.join(' '),
      670,
    );
    const inline = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)].filter((m) => !/\bsrc\s*=/.test(m[1]));
    const hashes = inline.map((m) => `'sha256-${createHash('sha256').update(m[2], 'utf8').digest('base64')}'`);
    check(
      `web ${path} theme script hash matches`,
      hashes.length >= 1 && hashes.every((x) => script.includes(x)),
      'every inline script hash in script-src',
      `${hashes.length} inline, ${hashes.filter((x) => script.includes(x)).length} allowed`,
      670,
    );
    check(
      `web ${path} style-src 'self'`,
      csp['style-src']?.join(' ') === "'self'",
      "'self'",
      csp['style-src']?.join(' '),
      670,
    );
    check(
      `web ${path} default-src 'self'`,
      csp['default-src']?.join(' ') === "'self'",
      "'self'",
      csp['default-src']?.join(' '),
      670,
    );
    check(
      `web ${path} connect/font same-origin`,
      csp['connect-src']?.join(' ') === "'self'" && csp['font-src']?.join(' ') === "'self'",
      "'self'",
      `${csp['connect-src']} / ${csp['font-src']}`,
      671,
    );
    check(
      `web ${path} frame-ancestors 'none'`,
      csp['frame-ancestors']?.join(' ') === "'none'",
      "'none'",
      csp['frame-ancestors']?.join(' '),
      670,
    );
    check(
      `web ${path} base-uri/object-src`,
      csp['base-uri']?.join(' ') === "'none'" && csp['object-src']?.join(' ') === "'none'",
      "'none'",
      `${csp['base-uri']} / ${csp['object-src']}`,
      670,
    );
    check(
      `web ${path} nosniff`,
      res.headers.get('x-content-type-options') === 'nosniff',
      'nosniff',
      res.headers.get('x-content-type-options'),
      670,
    );
    check(
      `web ${path} no cookies`,
      !res.headers.get('set-cookie'),
      'no Set-Cookie',
      res.headers.get('set-cookie'),
      671,
    );
  }
  const page = await (await fetch(web + '/')).text();
  const asset = /src="(\/assets\/[^"]+\.js)"/.exec(page)?.[1];
  if (asset) {
    const a = await fetch(web + asset);
    check(
      'asset immutable + nosniff',
      /immutable/.test(a.headers.get('cache-control') ?? '') && a.headers.get('x-content-type-options') === 'nosniff',
      'immutable, nosniff',
      `${a.headers.get('cache-control')} ${a.headers.get('x-content-type-options')}`,
      666,
    );
  } else skip('asset headers', 'no /assets script in index.html');
  const missingAsset = await fetch(web + '/assets/nope.js');
  check('missing asset is 404, not index.html', missingAsset.status === 404, '404', missingAsset.status, 670);
}
