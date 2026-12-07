// Hardening (D-043): every security header exactly once on every response type, directly on the API and through
// nginx; method handling (405), body limits (413), bad URLs (rewriteUrl → FR-57 / unknown-route 404).
// Expectations: NFR-5 "read-only API; CSP allowing only same-origin scripts and styles" (SPEC.md:670), FR-57
// (SPEC.md:220), FR-58 (SPEC.md:221), "Read-only JSON API under /api … application/json; charset=utf-8" (SPEC.md:179).
import http from 'node:http';

const NOT_FOUND = '{"error":"not_found","message":"Problem not found"}';
const SEC = ['x-content-type-options', 'x-frame-options', 'referrer-policy', 'content-security-policy'];
const AT_MOST_ONCE = ['cache-control', 'etag', 'content-type', 'strict-transport-security', 'allow', 'x-request-id'];

/** Raw request that keeps every header line (fetch and node's res.headers merge duplicates). */
const rawReq = (base, method, path, { headers = {}, body, rawLine } = {}) =>
  new Promise((resolve) => {
    const u = new URL(base);
    const done = (status, rawHeaders = [], text = '') => {
      const count = {};
      const first = {};
      for (let i = 0; i < rawHeaders.length; i += 2) {
        const k = rawHeaders[i].toLowerCase();
        count[k] = (count[k] ?? 0) + 1;
        first[k] ??= rawHeaders[i + 1];
      }
      let json = null;
      try {
        json = JSON.parse(text);
      } catch {
        /* not JSON */
      }
      resolve({ status, count, h: first, text, json });
    };
    if (rawLine) {
      // A hand-written request (malformed on purpose); parse the status line and headers ourselves.
      import('node:net').then(({ connect }) => {
        const s = connect(Number(u.port), u.hostname, () => s.end(rawLine));
        const chunks = [];
        s.on('data', (c) => chunks.push(c));
        s.on('error', (e) => done(`err ${e.code}`));
        s.on('close', () => {
          const txt = Buffer.concat(chunks).toString('latin1');
          const [head, ...rest] = txt.split('\r\n\r\n');
          const lines = head.split('\r\n');
          const status = Number(lines[0]?.split(' ')[1]) || `bad ${lines[0]}`;
          const rh = lines.slice(1).flatMap((l) => {
            const i = l.indexOf(':');
            return i > 0 ? [l.slice(0, i), l.slice(i + 1).trim()] : [];
          });
          done(status, rh, rest.join('\r\n\r\n'));
        });
      });
      return;
    }
    const rq = http.request({ host: u.hostname, port: u.port, method, path, headers }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => done(res.statusCode, res.rawHeaders, Buffer.concat(chunks).toString('utf8')));
    });
    rq.on('error', (e) => done(`err ${e.code}`));
    if (body !== undefined) rq.write(body);
    rq.end();
  });

export default async function hardening({ req, check, skip, errShape, BASE }) {
  const web = process.env.WEB_URL;
  const tag = (await req('GET', '/api/problems/two-sum')).headers.get('etag') ?? '';
  const page = web ? await (await fetch(web + '/')).text() : '';
  const asset = /src="(\/assets\/[^"]+\.js)"/.exec(page)?.[1];

  // [name, method, path, opts, expected status(es)]
  const cases = [
    ['200 list', 'GET', '/api/problems', {}, [200]],
    ['200 detail', 'GET', '/api/problems/two-sum', {}, [200]],
    ['304', 'GET', '/api/problems/two-sum', { headers: { 'if-none-match': tag } }, [304]],
    ['HEAD', 'HEAD', '/api/patterns', {}, [200]],
    ['404 FR-57', 'GET', '/api/problems/nope', {}, [404]],
    ['404 unknown route', 'GET', '/api/nope', {}, [404]],
    ['404 bad URL %C0%AF', 'GET', '/api/problems/%C0%AF', {}, [404]],
    ['404 bad URL %ff%fe', 'GET', '/api/problems/%ff%fe', {}, [404]],
    ['405 DELETE', 'DELETE', '/api/problems', {}, [405]],
    [
      '405 POST detail',
      'POST',
      '/api/problems/two-sum',
      { headers: { 'content-type': 'application/json' }, body: '{}' },
      [405],
    ],
    ['405 OPTIONS', 'OPTIONS', '/api/patterns', {}, [405]],
    ['405 /health', 'POST', '/health', {}, [405]],
    [
      '413/405 200 KB body',
      'POST',
      '/api/problems',
      { headers: { 'content-type': 'application/json' }, body: JSON.stringify({ x: 'a'.repeat(200_000) }) },
      [405, 413],
    ],
    ['200 /health', 'GET', '/health', {}, [200]],
  ];
  const targets = [['API', BASE]];
  if (web) targets.push(['nginx', web]);
  else skip('hardening via nginx', 'WEB_URL not set');

  for (const [where, base] of targets) {
    const all = [...cases];
    if (where === 'nginx') {
      all.push(
        ['200 HTML /', 'GET', '/', {}, [200]],
        ['200 HTML deep link', 'GET', '/p/two-sum?view=solution', {}, [200]],
        ['404 missing asset', 'GET', '/assets/nope.js', {}, [404]],
        [
          '413 2 MB body (nginx)',
          'POST',
          '/api/problems',
          { headers: { 'content-type': 'application/json' }, body: 'x'.repeat(2_000_000) },
          [413],
        ],
        // large_client_header_buffers 4 12k (web/nginx.conf): a realistic over-long slug reaches the app → FR-57 JSON.
        ['404 long URI 9 KB', 'GET', '/api/problems/' + 'a'.repeat(9000), {}, [404]],
        ['404 long URI 11.5 KB', 'GET', '/api/problems/' + 'a'.repeat(11_500), {}, [404]],
        // Beyond the buffer nginx answers 414 itself (the SPA, error_page 414): accepted risk A-5, docs/REDTEAM.md.
        ['414 URI beyond 12 KB (A-5)', 'GET', '/api/problems/' + 'a'.repeat(13_000), {}, [414]],
        ['400 malformed request', 'GET', '/', { rawLine: 'GET / HTTP/1.1\r\nConnection: close\r\n\r\n' }, [400]],
      );
      if (asset) all.push(['200 asset', 'GET', asset, {}, [200]]);
    }
    for (const [name, method, path, opts, want] of all) {
      const r = await rawReq(base, method, path, opts);
      const missing = SEC.filter((k) => r.count[k] !== 1);
      const dup = AT_MOST_ONCE.filter((k) => (r.count[k] ?? 0) > 1);
      check(
        `${where} ${name}: status`,
        want.includes(r.status),
        want.join('|'),
        r.status,
        name.includes('405')
          ? 179
          : name.includes('FR-57') || name.includes('bad URL') || name.includes('404 long URI')
            ? 220
            : 670,
      );
      check(
        `${where} ${name}: CSP, nosniff, X-Frame-Options, Referrer-Policy exactly once`,
        missing.length === 0,
        'each once',
        missing.map((k) => `${k}×${r.count[k] ?? 0}`).join(' ') || 'ok',
        670,
      );
      check(
        `${where} ${name}: no duplicated headers`,
        dup.length === 0 && !r.count['x-powered-by'] && !r.count['set-cookie'],
        'Cache-Control/ETag/Content-Type/HSTS/Allow ≤ 1, no X-Powered-By, no Set-Cookie',
        dup.map((k) => `${k}×${r.count[k]}`).join(' ') || 'ok',
        670,
      );
      if (r.h['content-security-policy'] && path.startsWith('/api')) {
        const csp = r.h['content-security-policy'];
        check(
          `${where} ${name}: CSP strict`,
          !/unsafe-inline|unsafe-eval|\*/.test(csp) && /frame-ancestors 'none'/.test(csp),
          "no unsafe-*, no wildcard, frame-ancestors 'none'",
          csp.slice(0, 80),
          670,
        );
      }
      // JSON error bodies in the spec's shape wherever the app answers (nginx's own 413/414/400 pages are HTML).
      const fromApp =
        where === 'API' || ((path.startsWith('/api') || path === '/health') && ![413, 414].includes(r.status));
      if (typeof r.status === 'number' && r.status >= 400 && fromApp) {
        check(
          `${where} ${name}: error shape`,
          errShape({ json: r.json }) && /^application\/json; charset=utf-8$/.test(r.h['content-type'] ?? ''),
          '{"error","message"} application/json; charset=utf-8',
          `${r.h['content-type']} ${r.text.slice(0, 70)}`,
          220,
        );
      }
      if (r.status === 405) {
        check(`${where} ${name}: Allow`, r.h.allow === 'GET, HEAD', 'GET, HEAD', r.h.allow, 179);
      }
      if (name.startsWith('404 bad URL') || name.startsWith('404 long URI')) {
        check(
          `${where} ${name}: FR-57 body + request id + cache headers`,
          r.text === NOT_FOUND && !!r.h['x-request-id'] && r.count['cache-control'] === 1,
          `${NOT_FOUND}, x-request-id, one Cache-Control`,
          `${r.text.slice(0, 60)} id=${!!r.h['x-request-id']} cc=${r.h['cache-control']}`,
          220,
        );
      }
    }
  }

  // Bad URLs never echo the raw path back (no reflected input in error bodies)
  for (const p of ['/api/problems/%C0%AF%3Cscript%3E', '/api/%E0%A4%A', '/api/problems/%']) {
    const r = await rawReq(BASE, 'GET', p);
    check(
      `bad URL ${p}`,
      r.status === 404 && errShape({ json: r.json }) && !/script|%E0|%C0/i.test(r.text),
      '404 error shape, no echo',
      `${r.status} ${r.text.slice(0, 60)}`,
      220,
    );
  }
  // Nothing was written by any of the above (read-only API, SPEC.md:179)
  const after = await req('GET', '/api/problems');
  check('still 13 problems after write attempts', (after.json ?? []).length === 13, 13, (after.json ?? []).length, 179);
}
