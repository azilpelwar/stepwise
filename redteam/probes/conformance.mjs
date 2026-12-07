// Spec conformance (FAILURE-DRILL #1): every status, field, header and body SPEC.md §5 states, taken from SPEC.md lines.
const keys = (o) =>
  Object.keys(o ?? {})
    .sort()
    .join(',');
const TOKEN_KINDS = new Set(['kw', 'num', 'str', 'com', 'id', 'punct', 'ws']);

export default async function conformance({ req, check, BASE, env }) {
  // FR-56 / NFR-8 (SPEC.md:186, 673)
  const h = await req('GET', env.HEALTH_PATH ?? '/health');
  check(
    'health body',
    h.status === 200 && h.text === (env.HEALTH_BODY ?? '{"status":"ok"}'),
    '200 {"status":"ok"}',
    `${h.status} ${h.text}`,
    186,
  );

  // FR-53 (SPEC.md:183)
  const pats = await req('GET', '/api/patterns');
  check('patterns 200 array', pats.status === 200 && Array.isArray(pats.json), '200 array', `${pats.status}`, 183);
  const pk = 'description,name,problemCount,slug,sortOrder';
  check(
    'patterns fields exact',
    (pats.json ?? []).every((p) => keys(p) === pk),
    pk,
    keys(pats.json?.[0]),
    183,
  );
  check(
    'patterns only with problems',
    (pats.json ?? []).every((p) => p.problemCount > 0),
    'problemCount > 0 for all',
    JSON.stringify((pats.json ?? []).map((p) => p.problemCount)),
    183,
  );
  check(
    'API content-type',
    pats.headers.get('content-type') === 'application/json; charset=utf-8',
    'application/json; charset=utf-8',
    pats.headers.get('content-type'),
    179,
  );

  // FR-54 (SPEC.md:184)
  const list = await req('GET', '/api/problems');
  const lk = 'approachCount,difficulty,lcNumber,pattern,scenarioTitle,slug,sortOrder,title';
  check(
    'problems fields exact',
    list.status === 200 && (list.json ?? []).every((p) => keys(p) === lk),
    lk,
    keys(list.json?.[0]),
    184,
  );
  check('problems non-empty', (list.json ?? []).length >= 1, '>= 1 problem (Two Sum)', (list.json ?? []).length, 184);

  // FR-55 (SPEC.md:185-218)
  const d = await req('GET', '/api/problems/two-sum');
  const dk =
    'approaches,constraints,difficulty,examples,hint,io,lcNumber,leetcodeUrl,pattern,slug,summary,title,watchOut';
  check('two-sum detail fields', d.status === 200 && keys(d.json) === dk, dk, `${d.status} ${keys(d.json)}`, 191);
  check('detail pattern shape', keys(d.json?.pattern) === 'name,slug', 'name,slug', keys(d.json?.pattern), 192);
  const twoSumRow = (list.json ?? []).find((p) => p.slug === 'two-sum');
  check(
    'scenarioTitle = Example 1 scenario title',
    twoSumRow?.scenarioTitle === d.json?.examples?.[0]?.scenario?.title,
    d.json?.examples?.[0]?.scenario?.title,
    twoSumRow?.scenarioTitle,
    184,
  );
  check(
    'approachCount = approaches.length',
    twoSumRow?.approachCount === d.json?.approaches?.length,
    d.json?.approaches?.length,
    twoSumRow?.approachCount,
    184,
  );
  check(
    'pattern in list = detail pattern slug',
    twoSumRow?.pattern === d.json?.pattern?.slug || twoSumRow?.pattern?.slug === d.json?.pattern?.slug,
    d.json?.pattern?.slug,
    JSON.stringify(twoSumRow?.pattern),
    184,
  );
  const ek = 'expected,idx,input,label,scenario';
  check(
    'example fields',
    (d.json?.examples ?? []).every((e) => keys(e) === ek) && d.json?.examples?.length === 3,
    `3 x ${ek}`,
    `${d.json?.examples?.length} x ${keys(d.json?.examples?.[0])}`,
    199,
  );
  check(
    'snippets in 3 languages',
    (d.json?.approaches ?? []).every((a) => keys(a.snippets) === 'javascript,python,typescript'),
    'javascript,python,typescript',
    keys(d.json?.approaches?.[0]?.snippets),
    211,
  );

  // FR-59 (SPEC.md:222): step markers removed, token classes from the fixed set
  const lines = (d.json?.approaches ?? []).flatMap((a) => Object.values(a.snippets).flatMap((s) => s.lines));
  const badKind = lines.flatMap((l) => l.tokens).filter((t) => !TOKEN_KINDS.has(t.t));
  check(
    'token classes',
    lines.length > 0 && badKind.length === 0,
    'only kw,num,str,com,id,punct,ws',
    `${badKind.length} other`,
    222,
  );
  const marker = lines.filter((l) => /(#|\/\/)@\s*[a-z0-9-]+\s*$/.test(l.tokens.map((t) => t.v).join('')));
  check('step markers removed', marker.length === 0, '0 lines ending in #@/ //@ markers', `${marker.length}`, 222);

  // FR-57 (SPEC.md:220)
  const nf = await req('GET', '/api/problems/no-such-problem');
  check(
    'unknown slug 404 body',
    nf.status === 404 && nf.text === '{"error":"not_found","message":"Problem not found"}',
    '404 {"error":"not_found","message":"Problem not found"}',
    `${nf.status} ${nf.text}`,
    220,
  );

  // FR-58 (SPEC.md:221)
  for (const path of ['/api/patterns', '/api/problems', '/api/problems/two-sum']) {
    const r = await req('GET', path);
    const etag = r.headers.get('etag');
    check(
      `${path} cache-control`,
      r.headers.get('cache-control') === 'public, max-age=300',
      'public, max-age=300',
      r.headers.get('cache-control'),
      221,
    );
    check(`${path} etag`, !!etag && /^"[^"]+"$/.test(etag), 'quoted ETag', etag, 221);
    const nm = await req('GET', path, { headers: { 'if-none-match': etag ?? '' } });
    check(
      `${path} If-None-Match → 304`,
      nm.status === 304 && nm.text === '' && nm.headers.get('etag') === etag,
      '304, empty body, same ETag',
      `${nm.status} body=${nm.text.length}B etag=${nm.headers.get('etag')}`,
      221,
    );
    check(
      `${path} 304 keeps cache-control`,
      nm.headers.get('cache-control') === 'public, max-age=300',
      'public, max-age=300',
      nm.headers.get('cache-control'),
      221,
    );
    const weak = await req('GET', path, { headers: { 'if-none-match': `"zzz", W/${etag}` } });
    check(`${path} weak/list If-None-Match → 304`, weak.status === 304, '304', weak.status, 221);
    const miss = await req('GET', path, { headers: { 'if-none-match': '"not-the-etag"' } });
    check(
      `${path} stale If-None-Match → 200`,
      miss.status === 200 && miss.text === r.text,
      '200 full body',
      miss.status,
      221,
    );
  }
  // ETag is from the content hash: stable across requests
  const e1 = (await req('GET', '/api/problems/two-sum')).headers.get('etag');
  const e2 = (await req('GET', '/api/problems/two-sum')).headers.get('etag');
  check('ETag stable', e1 === e2, 'same ETag twice', `${e1} / ${e2}`, 221);

  // Through the web proxy: /api keeps its prefix (SPEC.md:179 "proxied by web")
  const web = process.env.WEB_URL;
  if (web) {
    const viaWeb = await req('GET', '/api/problems/two-sum', { base: web });
    check(
      'web proxies /api',
      viaWeb.status === 200 && viaWeb.text === d.text,
      '200, same body as the API',
      viaWeb.status,
      179,
    );
    const nmWeb = await req('GET', '/api/problems/two-sum', { base: web, headers: { 'if-none-match': e1 ?? '' } });
    check('web proxy passes 304', nmWeb.status === 304, '304', nmWeb.status, 221);
  }
  // HEAD is GET without a body
  const head = await fetch(`${BASE}/api/problems`, { method: 'HEAD' });
  check('HEAD /api/problems', head.status === 200 && (await head.text()) === '', '200, no body', head.status, 183);
}
