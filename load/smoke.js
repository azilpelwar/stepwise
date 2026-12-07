// k6 load test for the read-only content API (SPEC §8, FR-53–FR-58). Run: make load (load/bench.sh starts an isolated
// stack and passes BASE_URL = http://app:<APP_PORT>, VUS, DURATION_S). The API has no writes and no auth, so the mix
// is reads in realistic proportions plus conditional revalidation (If-None-Match → 304), a few error paths, and a
// race detector: many VUs reading the SAME large problem with no think time, checking every body and ETag is the
// one taken before the load (a torn read or a re-seed under load would change them).
import http from 'k6/http';
import crypto from 'k6/crypto';
import { check, sleep } from 'k6';

const API = __ENV.BASE_URL || 'http://localhost:3000';
// The browser's path: nginx in the web container proxies /api to the app (production topology).
const WEB = __ENV.WEB_URL || 'http://web:80';
const VUS = Number(__ENV.VUS || 50);
const DUR = Number(__ENV.DURATION_S || 30);
const RATE = Number(__ENV.RATE || 300);
// The largest problem payload (~55 kB): worst case for the detail query and serialization.
const HOT = 'number-of-islands';

export const options = {
  scenarios: {
    // Users browsing through nginx: catalogue, patterns, one problem, think time. Ramps to VUS.
    browse: {
      executor: 'ramping-vus',
      stages: [
        { duration: `${Math.round(DUR / 3)}s`, target: VUS },
        { duration: `${DUR}s`, target: VUS },
        { duration: `${Math.round(DUR / 3)}s`, target: 0 },
      ],
      exec: 'browse',
      tags: { scenario: 'browse' },
    },
    // Throughput: a fixed arrival rate straight at the app, no think time, mixed endpoints. RATE (default 300/s) is
    // about 40% of one app instance's measured ceiling (~760/s), leaving headroom for k6 itself on the same machine.
    throughput: {
      executor: 'ramping-arrival-rate',
      startRate: 50,
      timeUnit: '1s',
      preAllocatedVUs: 100,
      maxVUs: 300,
      stages: [
        { duration: `${Math.round(DUR / 3)}s`, target: RATE },
        { duration: `${DUR}s`, target: RATE },
      ],
      exec: 'mixed',
      startTime: `${Math.round(DUR / 3)}s`,
      tags: { scenario: 'throughput' },
    },
    // Race detector: 30 VUs on the SAME record with no think time.
    contention: {
      executor: 'constant-vus',
      vus: 30,
      duration: `${Math.round(DUR / 2)}s`,
      startTime: `${Math.round(DUR / 2)}s`,
      exec: 'contention',
      tags: { scenario: 'contention' },
    },
  },
  summaryTrendStats: ['avg', 'min', 'med', 'max', 'p(90)', 'p(95)', 'p(99)'],
  thresholds: {
    http_req_failed: ['rate<0.01'],
    http_req_duration: ['p(95)<500', 'p(99)<1000'],
    'http_req_duration{scenario:browse}': ['p(95)<500'],
    'http_req_duration{scenario:throughput}': ['p(95)<500'],
    'http_req_duration{scenario:contention}': ['p(95)<500'],
    checks: ['rate>0.99'],
    // Integrity (body/ETag equal to the seeded baseline) must never fail: one torn or changed body fails the run,
    // instead of hiding under the 1% allowance of the global checks threshold.
    'checks{integrity:yes}': ['rate==1'],
  },
};

const sha = (s) => crypto.sha256(s || '', 'hex');
// Tag for checks that compare content with the baseline (strict threshold above).
const INTEGRITY = { integrity: 'yes' };
// Parses a 200 JSON response; anything else (error page, empty body, bad JSON) is null, so the check fails cleanly.
const jsonOf = (x) => {
  if (x.status !== 200 || !String(x.headers['Content-Type'] || '').includes('application/json')) return null;
  try {
    return x.json();
  } catch {
    return null;
  }
};

// Runs once: the content as seeded, before any load. Every later response is compared with it.
export function setup() {
  const list = http.get(`${API}/api/problems`);
  if (list.status !== 200) throw new Error(`GET /api/problems → ${list.status}; is the stack seeded?`);
  const slugs = list.json().map((p) => p.slug);
  const baseline = {
    problems: { etag: list.headers.Etag, hash: sha(list.body) },
    patterns: (() => {
      const r = http.get(`${API}/api/patterns`);
      return { etag: r.headers.Etag, hash: sha(r.body) };
    })(),
    detail: {},
  };
  for (const s of slugs) {
    const r = http.get(`${API}/api/problems/${s}`);
    baseline.detail[s] = { etag: r.headers.Etag, hash: sha(r.body) };
  }
  return { slugs, baseline };
}

const pick = (a) => a[Math.floor(Math.random() * a.length)];

function getList(base, data) {
  const conditional = Math.random() < 0.3;
  const r = http.get(`${base}/api/problems`, {
    headers: conditional ? { 'If-None-Match': data.baseline.problems.etag } : {},
    tags: { name: 'GET /api/problems' },
  });
  if (conditional) {
    check(r, { 'problems 304 when ETag matches': (x) => x.status === 304 && !x.body });
  } else {
    check(r, {
      'problems 200': (x) => x.status === 200,
      'problems shape': (x) => {
        const b = jsonOf(x);
        return Array.isArray(b) && b.length === data.slugs.length && typeof b[0].lcNumber === 'number';
      },
      'problems cache-control': (x) => x.headers['Cache-Control'] === 'public, max-age=300',
    });
    check(r, { 'problems body unchanged': (x) => sha(x.body) === data.baseline.problems.hash }, INTEGRITY);
  }
}

function getPatterns(base, data) {
  const r = http.get(`${base}/api/patterns`, { tags: { name: 'GET /api/patterns' } });
  check(r, {
    'patterns 200': (x) => x.status === 200,
    'patterns shape': (x) => {
      const b = jsonOf(x);
      return Array.isArray(b) && b.length > 0 && typeof b[0].problemCount === 'number';
    },
  });
  check(r, { 'patterns body unchanged': (x) => sha(x.body) === data.baseline.patterns.hash }, INTEGRITY);
}

function getDetail(base, data, slug) {
  const want = data.baseline.detail[slug];
  const conditional = Math.random() < 0.3;
  const r = http.get(`${base}/api/problems/${slug}`, {
    headers: conditional ? { 'If-None-Match': want.etag } : {},
    tags: { name: 'GET /api/problems/:slug' },
  });
  if (conditional) {
    check(r, { 'detail 304 when ETag matches': (x) => x.status === 304 && x.headers.Etag === want.etag }, INTEGRITY);
  } else {
    check(r, {
      'detail 200': (x) => x.status === 200,
      'detail shape': (x) => {
        const b = jsonOf(x);
        return !!b && b.slug === slug && Array.isArray(b.approaches) && b.approaches.length >= 1 && b.examples.length === 3;
      },
    });
    check(
      r,
      { 'detail body and ETag unchanged': (x) => x.headers.Etag === want.etag && sha(x.body) === want.hash },
      INTEGRITY,
    );
  }
}

function getMissing(base) {
  const r = http.get(`${base}/api/problems/no-such-problem`, {
    tags: { name: 'GET /api/problems/:slug (404)' },
    responseCallback: http.expectedStatuses(404),
  });
  check(r, {
    'unknown slug 404 not_found': (x) => {
      if (x.status !== 404 || !String(x.headers['Content-Type'] || '').includes('application/json')) return false;
      try {
        return x.json('error') === 'not_found';
      } catch {
        return false;
      }
    },
  });
}

// One page view: the catalogue (problems + patterns), then a problem; 5% hit an unknown slug.
export function browse(data) {
  getList(WEB, data);
  getPatterns(WEB, data);
  sleep(0.5 + Math.random());
  if (Math.random() < 0.05) getMissing(WEB);
  else getDetail(WEB, data, pick(data.slugs));
  sleep(0.5 + Math.random());
}

// One request per iteration, weighted like real traffic: problem pages dominate.
export function mixed(data) {
  const x = Math.random();
  if (x < 0.6) getDetail(API, data, pick(data.slugs));
  else if (x < 0.8) getList(API, data);
  else if (x < 0.97) getPatterns(API, data);
  else getMissing(API);
}

export function contention(data) {
  getDetail(API, data, HOT);
}

// After the load: every body and ETag must still be the seeded one (content unchanged, nothing re-seeded).
export function teardown(data) {
  const lists = [
    ['problems', http.get(`${API}/api/problems`)],
    ['patterns', http.get(`${API}/api/patterns`)],
  ];
  for (const [k, r] of lists) {
    check(r, { 'after load: lists unchanged': (x) => x.status === 200 && sha(x.body) === data.baseline[k].hash }, INTEGRITY);
  }
  for (const s of data.slugs) {
    const r = http.get(`${API}/api/problems/${s}`);
    check(r, {
      'after load: every problem unchanged': (x) =>
        x.status === 200 && x.headers.Etag === data.baseline.detail[s].etag && sha(x.body) === data.baseline.detail[s].hash,
    }, INTEGRITY);
  }
}

// Prints the key numbers and writes them as JSON for load/bench.sh (load/results/latest.json). No remote imports.
export function handleSummary(data) {
  const m = data.metrics;
  const dur = m.http_req_duration?.values ?? {};
  const failedThresholds = Object.entries(m)
    .filter(([, x]) => x.thresholds && Object.values(x.thresholds).some((t) => !t.ok))
    .map(([name]) => name);
  const per = {};
  for (const s of ['browse', 'throughput', 'contention']) {
    const v = m[`http_req_duration{scenario:${s}}`]?.values;
    if (v) per[s] = { p95_ms: v['p(95)'], p99_ms: v['p(99)'] ?? null, max_ms: v.max };
  }
  const result = {
    finished_at: new Date().toISOString(),
    requests: m.http_reqs?.values?.count ?? 0,
    rps: m.http_reqs?.values?.rate ?? 0,
    p95_ms: dur['p(95)'],
    p99_ms: dur['p(99)'],
    max_ms: dur.max,
    error_rate: m.http_req_failed?.values?.rate ?? 0,
    checks: { passes: m.checks?.values?.passes ?? 0, fails: m.checks?.values?.fails ?? 0 },
    integrity_checks: {
      passes: m['checks{integrity:yes}']?.values?.passes ?? 0,
      fails: m['checks{integrity:yes}']?.values?.fails ?? 0,
    },
    scenarios: per,
    failed_thresholds: failedThresholds,
    pass: failedThresholds.length === 0,
  };
  const f = (v) => (v === undefined || v === null ? '-' : v.toFixed(1));
  const text = [
    '',
    `requests ${result.requests} (${f(result.rps)}/s) · p95 ${f(result.p95_ms)} ms · p99 ${f(result.p99_ms)} ms · max ${f(result.max_ms)} ms · errors ${(result.error_rate * 100).toFixed(2)}%`,
    ...Object.entries(per).map(([k, v]) => `  ${k}: p95 ${f(v.p95_ms)} ms · max ${f(v.max_ms)} ms`),
    `checks: ${result.checks.passes} passed, ${result.checks.fails} failed (integrity: ${result.integrity_checks.passes} passed, ${result.integrity_checks.fails} failed)`,
    `result: ${result.pass ? 'PASS' : `FAIL (${failedThresholds.join(', ')})`}`,
    '',
  ].join('\n');
  return { stdout: text, [__ENV.SUMMARY || 'summary.json']: JSON.stringify(result, null, 2) };
}
