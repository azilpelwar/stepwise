// All 13 problems through the API (FR-53..FR-59, SPEC.md:183-222), checked against the spec's own content tables:
// §8.1 patterns (SPEC.md:422-431), §9 problem headings P01-P13 (SPEC.md:487-646) and their approach lists,
// FR-45 order (SPEC.md:165), FR-48 three examples (SPEC.md:168), §8.2/§8.3 field limits (SPEC.md:436-450).
// Expectations are written out here from SPEC.md, never read from docs/API.md or content/.
const keys = (o) =>
  Object.keys(o ?? {})
    .sort()
    .join(',');
const TOKEN_KINDS = new Set(['kw', 'num', 'str', 'com', 'id', 'punct', 'ws']);

// SPEC.md:424-431
const PATTERNS = [
  ['arrays-hashing', 'Arrays & Hashing', 1, 2],
  ['two-pointers-window', 'Two Pointers & Sliding Window', 2, 2],
  ['binary-search', 'Binary Search', 3, 1],
  ['stack-linked-list', 'Stacks & Linked Lists', 4, 2],
  ['trees', 'Trees', 5, 1],
  ['graphs', 'Graphs', 6, 2],
  ['intervals', 'Intervals', 7, 1],
  ['dynamic-programming', 'Dynamic Programming', 8, 2],
];
// [line, lcNumber, title, difficulty, pattern, approaches (default marked *)] from the P-headings and approach bullets.
const PROBLEMS = [
  [487, 1, 'Two Sum', 'easy', 'arrays-hashing', ['brute-force', 'hash-map*']],
  [502, 20, 'Valid Parentheses', 'easy', 'stack-linked-list', ['remove-pairs', 'stack*']],
  [515, 121, 'Best Time to Buy and Sell Stock', 'easy', 'two-pointers-window', ['brute-force', 'one-pass*']],
  [
    528,
    3,
    'Longest Substring Without Repeating Characters',
    'medium',
    'two-pointers-window',
    ['window-set', 'window-jump*'],
  ],
  [541, 33, 'Search in Rotated Sorted Array', 'medium', 'binary-search', ['linear-scan', 'binary-search*']],
  [554, 206, 'Reverse Linked List', 'easy', 'stack-linked-list', ['iterative*', 'recursive']],
  [567, 226, 'Invert Binary Tree', 'easy', 'trees', ['recursive-dfs*', 'bfs-queue']],
  [580, 200, 'Number of Islands', 'medium', 'graphs', ['dfs-flood*', 'bfs-flood']],
  [593, 207, 'Course Schedule', 'medium', 'graphs', ['kahn-bfs*', 'dfs-cycle']],
  [606, 70, 'Climbing Stairs', 'easy', 'dynamic-programming', ['recursion', 'memo', 'bottom-up*']],
  [620, 1143, 'Longest Common Subsequence', 'medium', 'dynamic-programming', ['dp-table*', 'two-row']],
  [633, 56, 'Merge Intervals', 'medium', 'intervals', ['sort-and-sweep*', 'event-count']],
  [646, 347, 'Top K Frequent Elements', 'medium', 'arrays-hashing', ['heap', 'bucket-sort*']],
];
const LIST_KEYS = 'approachCount,difficulty,lcNumber,pattern,scenarioTitle,slug,sortOrder,title';
const DETAIL_KEYS =
  'approaches,constraints,difficulty,examples,hint,io,lcNumber,leetcodeUrl,pattern,slug,summary,title,watchOut';

export default async function content({ req, check }) {
  const web = process.env.WEB_URL;

  // FR-53 against §8.1
  const pats = await req('GET', '/api/patterns');
  const got = (pats.json ?? []).map((p) => [p.slug, p.name, p.sortOrder, p.problemCount]);
  check(
    'patterns = §8.1 table (slug, name, sortOrder, problemCount), in order',
    JSON.stringify(got) === JSON.stringify(PATTERNS),
    'the 8 rows of §8.1',
    JSON.stringify(got).slice(0, 160),
    422,
  );
  check(
    'pattern descriptions non-empty',
    (pats.json ?? []).every((p) => typeof p.description === 'string' && p.description.trim().length > 0),
    'non-empty strings',
    (pats.json ?? []).filter((p) => !p.description?.trim()).length + ' empty',
    183,
  );

  // FR-54 against the P-headings, FR-45 order
  const list = await req('GET', '/api/problems');
  const rows = list.json ?? [];
  check('13 problems listed', rows.length === 13, 13, rows.length, 487);
  check(
    'list rows: exact fields',
    rows.every((r) => keys(r) === LIST_KEYS),
    LIST_KEYS,
    keys(rows.find((r) => keys(r) !== LIST_KEYS)),
    184,
  );
  const patOrder = Object.fromEntries(PATTERNS.map(([s, , o]) => [s, o]));
  const sorted = [...rows].sort((a, b) => patOrder[a.pattern] - patOrder[b.pattern] || a.sortOrder - b.sortOrder);
  check(
    'FR-45 order: pattern order, then sortOrder',
    rows.map((r) => r.slug).join() === sorted.map((r) => r.slug).join(),
    sorted.map((r) => r.slug).join(' '),
    rows.map((r) => r.slug).join(' '),
    165,
  );
  check(
    'pattern problemCount = rows per pattern',
    (pats.json ?? []).every((p) => p.problemCount === rows.filter((r) => r.pattern === p.slug).length),
    'counts match',
    JSON.stringify((pats.json ?? []).map((p) => [p.slug, rows.filter((r) => r.pattern === p.slug).length])),
    183,
  );

  for (const [line, lc, title, diff, pattern, approaches] of PROBLEMS) {
    const row = rows.find((r) => r.lcNumber === lc);
    const tag = `P${String(PROBLEMS.findIndex((p) => p[1] === lc) + 1).padStart(2, '0')} #${lc}`;
    check(
      `${tag} list row`,
      !!row && row.title === title && row.difficulty === diff && row.pattern === pattern,
      `${title} · ${diff} · ${pattern}`,
      row ? `${row.title} · ${row.difficulty} · ${row.pattern}` : 'missing',
      line,
    );
    if (!row) continue;
    const path = `/api/problems/${row.slug}`;
    const d = await req('GET', path);
    const p = d.json ?? {};
    check(
      `${tag} detail 200, exact fields`,
      d.status === 200 && keys(p) === DETAIL_KEYS,
      DETAIL_KEYS,
      `${d.status} ${keys(p)}`,
      185,
    );
    check(
      `${tag} detail matches list`,
      p.slug === row.slug &&
        p.lcNumber === lc &&
        p.title === title &&
        p.difficulty === diff &&
        keys(p.pattern) === 'name,slug' &&
        p.pattern.slug === pattern &&
        p.pattern.name === PATTERNS.find((x) => x[0] === pattern)[1],
      `${row.slug} #${lc} ${pattern}`,
      `${p.slug} #${p.lcNumber} ${JSON.stringify(p.pattern)}`,
      192,
    );
    check(
      `${tag} leetcodeUrl`,
      p.leetcodeUrl === `https://leetcode.com/problems/${row.slug}/`,
      `https://leetcode.com/problems/${row.slug}/`,
      p.leetcodeUrl,
      193,
    );
    check(
      `${tag} text limits (summary ≤600, hint ≤160, watchOut ≤140|null)`,
      typeof p.summary === 'string' &&
        p.summary.length > 0 &&
        p.summary.length <= 600 &&
        typeof p.hint === 'string' &&
        p.hint.length > 0 &&
        p.hint.length <= 160 &&
        (p.watchOut === null || (typeof p.watchOut === 'string' && p.watchOut.length <= 140)),
      'within §8.2 limits',
      `${p.summary?.length}/${p.hint?.length}/${p.watchOut?.length ?? 'null'}`,
      436,
    );
    check(
      `${tag} io + constraints`,
      Array.isArray(p.io?.inputs) &&
        p.io.inputs.length > 0 &&
        p.io.inputs.every((i) => keys(i) === 'description,name,type') &&
        keys(p.io.output) === 'description,type' &&
        Array.isArray(p.constraints) &&
        p.constraints.every((c) => typeof c === 'string'),
      'io.inputs[{name,type,description}], io.output{type,description}, constraints string[]',
      `${keys(p.io?.inputs?.[0])} / ${keys(p.io?.output)} / ${Array.isArray(p.constraints)}`,
      194,
    );

    // FR-48, §8.3
    const ex = p.examples ?? [];
    const exOk = ex.every(
      (e, i) =>
        keys(e) === 'expected,idx,input,label,scenario' &&
        e.idx === i + 1 &&
        typeof e.label === 'string' &&
        e.label.length > 0 &&
        typeof e.input === 'object' &&
        e.input !== null &&
        typeof e.scenario?.title === 'string' &&
        e.scenario.title.length <= 40 &&
        typeof e.scenario.story === 'string' &&
        e.scenario.story.length <= 140 &&
        typeof e.scenario.icon === 'string' &&
        Array.isArray(e.scenario.mapping) &&
        e.scenario.mapping.length >= 2 &&
        e.scenario.mapping.length <= 4 &&
        ['goal', 'answer'].every(
          (k) => typeof e.scenario.narration?.[k] === 'string' && e.scenario.narration[k].length <= 140,
        ) &&
        // watchOut is optional, ≤ 140 chars like goal and answer (SPEC.md:450)
        (e.scenario.narration.watchOut === undefined ||
          (typeof e.scenario.narration.watchOut === 'string' && e.scenario.narration.watchOut.length <= 140)),
    );
    check(
      `${tag} 3 examples, idx 1-3, each with a scenario within §8.3 limits`,
      ex.length === 3 && exOk,
      '3 valid examples',
      `${ex.length}, valid=${exOk}`,
      168,
    );
    check(
      `${tag} scenarioTitle = Example 1's`,
      row.scenarioTitle === ex[0]?.scenario?.title,
      ex[0]?.scenario?.title,
      row.scenarioTitle,
      184,
    );
    const names = Object.values(ex.flatMap((e) => Object.values(e.scenario?.names ?? {}))).flatMap((n) =>
      Array.isArray(n) ? n : Object.values(n),
    );
    check(
      `${tag} scenario names non-empty, ≤ 12 chars`,
      names.every((n) => typeof n === 'string' && n.trim().length > 0 && n.length <= 12),
      '1-12 chars',
      names.filter((n) => typeof n !== 'string' || !n.trim() || n.length > 12).join('|') || 'all ok',
      447,
    );

    // approaches: keys and default from the spec's approach bullets; exactly one default (SPEC.md:437)
    const ap = p.approaches ?? [];
    const want = approaches
      .map((a) => a.replace('*', ''))
      .sort()
      .join(',');
    const wantDefault = approaches.find((a) => a.endsWith('*')).replace('*', '');
    check(
      `${tag} approach keys`,
      ap
        .map((a) => a.key)
        .sort()
        .join(',') === want,
      want,
      ap
        .map((a) => a.key)
        .sort()
        .join(','),
      line,
    );
    // FR-46 "fixed order" (SPEC.md:166): served in the order of the P-section's approach bullets, not sorted.
    const wantOrder = approaches.map((a) => a.replace('*', '')).join(',');
    check(
      `${tag} approach order = spec bullet order`,
      ap.map((a) => a.key).join(',') === wantOrder,
      wantOrder,
      ap.map((a) => a.key).join(','),
      166,
    );
    const defs = ap.filter((a) => a.isDefault === true);
    check(
      `${tag} exactly one default = ${wantDefault}`,
      defs.length === 1 && defs[0].key === wantDefault,
      wantDefault,
      defs.map((a) => a.key).join(',') || 'none',
      437,
    );
    check(`${tag} approachCount`, row.approachCount === ap.length, ap.length, row.approachCount, 184);
    check(
      `${tag} approach fields`,
      ap.every(
        (a) =>
          keys(a) === 'insight,isDefault,key,name,snippets,space,spaceWhy,time,timeWhy' &&
          /^[a-z0-9-]+$/.test(a.key) &&
          typeof a.name === 'string' &&
          a.name.trim().length > 0 &&
          typeof a.insight === 'string' &&
          a.insight.length <= 220,
      ),
      'insight,isDefault,key,name,snippets,space,spaceWhy,time,timeWhy; name non-empty; insight ≤ 220',
      keys(ap[0]),
      210,
    );
    check(
      `${tag} snippets in python, javascript, typescript`,
      ap.every((a) => keys(a.snippets) === 'javascript,python,typescript'),
      'javascript,python,typescript',
      keys(ap.find((a) => keys(a.snippets) !== 'javascript,python,typescript')?.snippets) || 'all ok',
      438,
    );
    // FR-59
    const lines = ap.flatMap((a) => Object.values(a.snippets ?? {}).flatMap((s) => s.lines ?? []));
    const bad = lines.flatMap((l) => l.tokens ?? []).filter((t) => !TOKEN_KINDS.has(t.t) || typeof t.v !== 'string');
    const markers = lines.filter((l) =>
      /(#|\/\/)\s*@\s*[a-z0-9-]+\s*$/.test((l.tokens ?? []).map((t) => t.v).join('')),
    );
    check(
      `${tag} FR-59 tokens classified, markers removed`,
      lines.length > 0 && bad.length === 0 && markers.length === 0,
      '0 bad tokens, 0 marker lines',
      `${lines.length} lines, ${bad.length} bad, ${markers.length} markers`,
      222,
    );

    // FR-58 per problem
    const etag = d.headers.get('etag');
    const nm = await req('GET', path, { headers: { 'if-none-match': etag ?? '' } });
    check(
      `${tag} Cache-Control + ETag + 304`,
      d.headers.get('cache-control') === 'public, max-age=300' &&
        /^"[^"]+"$/.test(etag ?? '') &&
        nm.status === 304 &&
        nm.text === '',
      'public, max-age=300; quoted ETag; If-None-Match → 304',
      `${d.headers.get('cache-control')}; ${etag}; ${nm.status}`,
      221,
    );
    if (web) {
      const w = await req('GET', path, { base: web });
      const wn = await req('GET', path, { base: web, headers: { 'if-none-match': etag ?? '' } });
      check(
        `${tag} via nginx: same body, 304`,
        w.status === 200 && w.text === d.text && wn.status === 304,
        '200 same body, 304',
        `${w.status} same=${w.text === d.text} ${wn.status}`,
        179,
      );
    }
  }

  // FR-57 through nginx too, and for slugs that look like real ones
  for (const base of [undefined, web].filter((b) => b !== '')) {
    for (const slug of ['two-sum-2', 'climbing-stair', 'top-k-frequent-element']) {
      const r = await req('GET', `/api/problems/${slug}`, { base });
      check(
        `FR-57 ${slug}${base ? ' via nginx' : ''}`,
        r.status === 404 && r.text === '{"error":"not_found","message":"Problem not found"}',
        '404 {"error":"not_found","message":"Problem not found"}',
        `${r.status} ${r.text.slice(0, 70)}`,
        220,
      );
    }
  }
}
