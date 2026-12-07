// Security (FAILURE-DRILL #5), black-box. No auth or users exist (D-004), so the attacks are slug injection and
// encoding tricks, method tampering, header abuse, path traversal through nginx and leakage.
const NOT_FOUND = '{"error":"not_found","message":"Problem not found"}';
const STACK =
  /\bat [\w.<>]+ \(|\/app\/(dist|node_modules)|node:internal|SequelizeError|syntax error at or near|pg_|ECONN/;

export default async function security({ req, raw, check, BASE, errShape }) {
  const web = process.env.WEB_URL;
  const all = [];
  const r = async (...a) => {
    const res = await req(...a);
    all.push(res);
    return res;
  };

  // Slug injection, traversal and encoding tricks: always the FR-57 404 (SPEC.md:220), never 500.
  const slugs = [
    "two-sum'--",
    'two-sum"; DROP TABLE problems;--',
    "' OR '1'='1",
    'two-sum%00',
    '%00',
    'TWO-SUM',
    'Two-Sum',
    'two-sum%20',
    '%20two-sum',
    'tw%6F-sum%3F',
    'twο-sum',
    '%E2%80%AEmus-owt',
    '..',
    '..%2f..%2fhealth',
    '%2e%2e%2f%2e%2e%2fetc%2fpasswd',
    '..%252f..%252fetc%252fpasswd',
    'two-sum%2f..%2ftwo-sum',
    'two-sum;x=1',
    '$%7Bjndi:ldap://x%7D',
    '%7B%7B7*7%7D%7D',
    '%3Cscript%3Ealert(1)%3C%2Fscript%3E',
    'a'.repeat(81),
    'a'.repeat(5000),
    '-',
    '--',
    'two-sum-',
    '%F0%9F%92%A5',
    '%C0%AF',
    '%ff%fe',
    'two_sum',
    'two-sum.json',
    '*',
    '%2A',
  ];
  for (const s of slugs) {
    const res = await raw('GET', `/api/problems/${encodeURI(s).replace(/%25/g, '%')}`);
    all.push(res);
    check(
      `slug ${s.slice(0, 40)}`,
      res.status === 404 && res.text === NOT_FOUND,
      `404 ${NOT_FOUND}`,
      `${res.status} ${res.text.slice(0, 80)}`,
      220,
    );
  }
  for (const s of ['two-sum/', 'two-sum/..', 'two-sum/../../patterns', 'x/y/z']) {
    const res = await raw('GET', `/api/problems/${s}`);
    all.push(res);
    check(
      `extra segments ${s}`,
      res.status === 404 && errShape(res),
      '404 error shape',
      `${res.status} ${res.text.slice(0, 80)}`,
      220,
    );
  }
  const twoSum = await r('GET', '/api/problems/two-sum?slug=../../x&__proto__[x]=1&constructor=1');
  check(
    'junk query params ignored',
    twoSum.status === 200 && twoSum.json?.slug === 'two-sum',
    '200 two-sum',
    twoSum.status,
    185,
  );
  const polluted = await r('GET', '/api/problems?limit=-1&offset=99999999999999999999&sort=1;DROP');
  check(
    'list query pollution',
    polluted.status === 200 && Array.isArray(polluted.json),
    '200 array',
    polluted.status,
    184,
  );

  // Method tampering: read-only API (SPEC.md:179 "Read-only JSON API", NFR-5 SPEC.md:670).
  for (const m of ['POST', 'PUT', 'PATCH', 'DELETE']) {
    for (const p of ['/api/problems', '/api/problems/two-sum', '/api/patterns']) {
      const res = await r(m, p, { body: { slug: 'evil', title: 'x' } });
      check(
        `${m} ${p}`,
        res.status >= 400 && res.status < 500 && errShape(res),
        '4xx error shape (read-only)',
        `${res.status} ${res.text.slice(0, 60)}`,
        670,
      );
    }
  }
  const after = await r('GET', '/api/problems');
  check('no write happened', !after.text.includes('evil'), 'list unchanged', after.json?.length, 670);
  for (const m of ['TRACE', 'PROPFIND', 'FOO']) {
    const res = await raw(m, '/api/problems');
    check(
      `${m} /api/problems`,
      typeof res.status === 'number' ? res.status >= 400 && res.status < 500 : true,
      '4xx or refused',
      res.status,
      670,
    );
  }
  const override = await r('GET', '/api/problems/two-sum', { headers: { 'x-http-method-override': 'DELETE' } });
  check('X-HTTP-Method-Override ignored', override.status === 200, '200', override.status, 670);
  const bigBody = await r('POST', '/api/problems', {
    raw: 'x'.repeat(2_000_000),
    headers: { 'content-type': 'application/json' },
  });
  check('2 MB POST body', bigBody.status >= 400 && bigBody.status < 500, '4xx, not parsed', bigBody.status, 670);

  // Header abuse
  const hugeInm = await r('GET', '/api/problems/two-sum', {
    headers: { 'if-none-match': `"${'a'.repeat(8000)}", `.repeat(1) + '"x",'.repeat(500) },
  });
  check('8 KB If-None-Match', hugeInm.status === 200, '200 (no match), no 5xx', hugeInm.status, 221);
  const tooBig = await raw('GET', '/api/problems', { headers: { 'if-none-match': 'a'.repeat(70_000) } });
  check(
    '70 KB header',
    tooBig.status === 431 || tooBig.status === 400 || String(tooBig.status).startsWith('err'),
    '431/400 or connection refused, never 5xx',
    tooBig.status,
    670,
  );
  for (const a of [
    'text/html',
    'application/xml',
    '*/*;q=0',
    'application/json;q=0, text/plain',
    '"><script>',
    'a'.repeat(4000),
  ]) {
    const res = await r('GET', '/api/problems/two-sum', { headers: { accept: a } });
    check(
      `Accept: ${a.slice(0, 30)}`,
      res.status === 200 || res.status === 406,
      '200 JSON or 406, never 5xx',
      res.status,
      179,
    );
    if (res.status === 200)
      check(
        `Accept: ${a.slice(0, 30)} stays JSON`,
        res.headers.get('content-type')?.startsWith('application/json'),
        'application/json',
        res.headers.get('content-type'),
        179,
      );
  }
  for (const v of ['*', '""', 'W/', ',,,,', '"\u0000"']) {
    const res = await raw('GET', '/api/problems/two-sum', { headers: { 'if-none-match': v } });
    check(
      `If-None-Match ${JSON.stringify(v)}`,
      [200, 304, 400].includes(res.status) || String(res.status).startsWith('err'),
      '200/304, never 5xx',
      res.status,
      221,
    );
  }
  const hostAbuse = await r('GET', '/api/problems', {
    headers: { 'x-forwarded-host': 'evil.example', 'x-original-url': '/admin' },
  });
  check('X-Forwarded-Host / X-Original-URL', hostAbuse.status === 200, '200, ignored', hostAbuse.status, 179);

  // CORS: same origin only (the UI reaches the API through the web proxy)
  const cors = await r('GET', '/api/problems', { headers: { origin: 'https://evil.example' } });
  check(
    'no CORS for foreign origin',
    !cors.headers.get('access-control-allow-origin'),
    'no Access-Control-Allow-Origin',
    cors.headers.get('access-control-allow-origin'),
    179,
  );
  const pre = await r('OPTIONS', '/api/problems', {
    headers: { origin: 'https://evil.example', 'access-control-request-method': 'GET' },
  });
  check(
    'CORS preflight refused',
    !pre.headers.get('access-control-allow-origin'),
    'no Access-Control-Allow-Origin',
    `${pre.status} ${pre.headers.get('access-control-allow-origin')}`,
    179,
  );

  // Through nginx: traversal, dotfiles, server internals
  if (web) {
    const leaks = [
      '/../../etc/passwd',
      '/..%2f..%2fetc%2fpasswd',
      '/%2e%2e/%2e%2e/etc/passwd',
      '/.env',
      '/.git/config',
      '/etc/nginx/conf.d/default.conf',
      '/api/../../etc/passwd',
      '/api/%2e%2e/%2e%2e/etc/passwd',
      '/assets/../../../etc/passwd',
      '/api/problems/..%2f..%2f..%2fhealth',
      '/nginx.conf',
      '/stepwise-csp.conf',
      '/server-status',
    ];
    for (const p of leaks) {
      const res = await raw('GET', p, { base: web });
      const leaked = /root:x:0:0|\[core\]|server_name|proxy_pass|add_header/.test(res.text);
      check(
        `web ${p}`,
        !leaked && res.status !== 500,
        'no file contents, no 5xx',
        `${res.status} ${leaked ? 'LEAK' : ''}`,
        670,
      );
    }
    const srv = (await fetch(web + '/')).headers.get('server') ?? '';
    check('nginx hides its version', !/\d/.test(srv), 'Server without version', srv, 670);
  }

  // Leakage: no stack traces, SQL or file paths in any response collected above
  const leaky = all.filter((x) => STACK.test(x.text));
  check(
    'no stack traces / internals',
    leaky.length === 0,
    '0 responses with stack/SQL/paths',
    `${leaky.length} ${leaky[0]?.text.slice(0, 80) ?? ''}`,
    670,
  );
  const fiveHundreds = all.filter((x) => x.status >= 500);
  check('no 5xx in security probes', fiveHundreds.length === 0, '0', fiveHundreds.length, 670);
  const health = await req('GET', '/health');
  check('app alive after abuse', health.status === 200, '200', health.status, 186);
}
