import { readFileSync } from 'node:fs';
import { Writable } from 'node:stream';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app.js';
import { createTestApp } from './helpers/app.js';
import { seedFixtureContent } from './helpers/content.js';
import { resetDb } from './helpers/db.js';

/**
 * /security-audit (S26). The API is read-only and public (no auth, no user data, NFR-5), so ID tampering, ownership
 * and token checks do not apply; what an attacker can still reach is: every route with hostile paths, query strings,
 * methods, bodies and headers, the error paths, the logs, and the headers on every kind of response.
 */

let app: FastifyInstance;

beforeAll(async () => {
  await resetDb();
  await seedFixtureContent();
  app = await createTestApp();
});

afterAll(async () => {
  await app.close();
});

const NOT_FOUND = { error: 'not_found', message: 'Problem not found' };
const INJECTIONS = [
  "' OR 1=1 --",
  "two-sum' OR '1'='1",
  'two-sum; DROP TABLE problems; --',
  '<script>alert(1)</script>',
  '../../etc/passwd',
  '%00',
  '__proto__',
  'constructor',
  'two-sum%0d%0aSet-Cookie:%20x=1',
  '$(id)',
];

/** nginx's policy (web/vite-csp.ts buildCsp) without the theme script hash, in helmet's serialization. */
const API_CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data:",
  "font-src 'self'",
  "connect-src 'self'",
  "frame-ancestors 'none'",
  "base-uri 'none'",
  "form-action 'none'",
  "object-src 'none'",
].join(';');

/** helmet's headers, present on every API response. */
function expectSecurityHeaders(headers: Record<string, unknown>) {
  expect(headers['x-content-type-options']).toBe('nosniff');
  expect(headers['x-frame-options']).toBe('DENY');
  expect(headers['content-security-policy']).toBe(API_CSP);
  expect(headers['referrer-policy']).toBe('strict-origin-when-cross-origin');
  expect(headers['x-powered-by']).toBeUndefined();
  expect(headers['access-control-allow-origin']).toBeUndefined();
  expect(headers['set-cookie']).toBeUndefined();
}

describe('injection in the slug and query string', () => {
  it.each(INJECTIONS)('GET /api/problems/%s is the FR-57 404, never 500 and never a match', async (raw) => {
    const res = await app.inject({ method: 'GET', url: `/api/problems/${encodeURIComponent(raw)}` });
    expect(res.statusCode).toBe(404);
    expect(res.json()).toEqual(NOT_FOUND);
    expectSecurityHeaders(res.headers);
  });

  it('ignores hostile query parameters on every list route (no filter, no change in output)', async () => {
    for (const url of ['/api/problems', '/api/patterns']) {
      const plain = await app.inject({ method: 'GET', url });
      const q = encodeURIComponent("' OR 1=1 --");
      const hostile = await app.inject({
        method: 'GET',
        url: `${url}?slug=${q}&limit=-1&offset=1e999&__proto__[x]=1&constructor[prototype][y]=1&sort=${q}`,
      });
      expect(hostile.statusCode).toBe(200);
      expect(hostile.body).toBe(plain.body);
    }
    expect(({} as Record<string, unknown>).x).toBeUndefined();
    expect(({} as Record<string, unknown>).y).toBeUndefined();
  });

  it('a very long query string does not fail the request', async () => {
    const res = await app.inject({ method: 'GET', url: `/api/problems?x=${'a'.repeat(50_000)}` });
    expect(res.statusCode).toBe(200);
  });
});

describe('writes are impossible (mass assignment, read-only API)', () => {
  it.each(['POST', 'PUT', 'PATCH', 'DELETE'] as const)(
    '%s with a body naming server-owned fields → 405, nothing changes',
    async (method) => {
      const before = await app.inject({ method: 'GET', url: '/api/problems/two-sum' });
      const res = await app.inject({
        method,
        url: '/api/problems/two-sum',
        payload: { id: 1, slug: 'pwned', title: 'pwned', contentHash: 'x', role: 'admin', __proto__: { a: 1 } },
      });
      expect(res.statusCode).toBe(405);
      expect(res.headers.allow).toBe('GET, HEAD');
      expectSecurityHeaders(res.headers);
      const after = await app.inject({ method: 'GET', url: '/api/problems/two-sum' });
      expect(after.body).toBe(before.body);
    },
  );

  it('malformed JSON, a wrong content type and an over-limit body never give 500', async () => {
    const cases = [
      { headers: { 'content-type': 'application/json' }, payload: '{"a":' },
      { headers: { 'content-type': 'application/xml' }, payload: '<a/>' },
      { headers: { 'content-type': 'application/json' }, payload: JSON.stringify({ a: 'x'.repeat(200 * 1024) }) },
      { headers: { 'content-type': 'application/json' }, payload: '{"__proto__":{"polluted":true}}' },
    ];
    for (const url of ['/api/problems', '/nope', '/api/nope']) {
      for (const c of cases) {
        const res = await app.inject({ method: 'POST', url, ...c });
        expect(res.statusCode).toBeGreaterThanOrEqual(400);
        expect(res.statusCode).toBeLessThan(500);
        expect(Object.keys(res.json())).toEqual(['error', 'message']);
        expect(res.body).not.toMatch(/at \w+ \(|node_modules|stack/i);
        expectSecurityHeaders(res.headers);
      }
    }
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it('a body over the 100 kB limit on an unknown path → 413 payload_too_large with the headers', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/nope',
      headers: { 'content-type': 'application/json' },
      payload: JSON.stringify({ a: 'x'.repeat(200 * 1024) }),
    });
    expect(res.statusCode).toBe(413);
    expect(res.json()).toEqual({ error: 'payload_too_large', message: 'Request is not valid' });
    expectSecurityHeaders(res.headers);
  });
});

describe('security headers on every response type', () => {
  it.each([
    ['200 list', '/api/problems', {}, 200],
    ['200 detail', '/api/problems/two-sum', {}, 200],
    ['200 health', '/health', {}, 200],
    ['404 problem', '/api/problems/nope', {}, 404],
    ['404 route', '/api/nope', {}, 404],
    ['404 outside /api', '/nope', {}, 404],
    ['404 bad percent-encoding', '/api/problems/%C0%AF', {}, 404],
  ] as const)('%s', async (_name, url, headers, status) => {
    const res = await app.inject({ method: 'GET', url, headers });
    expect(res.statusCode).toBe(status);
    expectSecurityHeaders(res.headers);
  });

  it('304 Not Modified', async () => {
    const first = await app.inject({ method: 'GET', url: '/api/problems' });
    const res = await app.inject({
      method: 'GET',
      url: '/api/problems',
      headers: { 'if-none-match': String(first.headers.etag) },
    });
    expect(res.statusCode).toBe(304);
    expectSecurityHeaders(res.headers);
  });

  it('a cross-origin request gets no CORS grant (same-origin only, through the /api proxy)', async () => {
    for (const method of ['GET', 'OPTIONS'] as const) {
      const res = await app.inject({
        method,
        url: '/api/problems',
        headers: { origin: 'https://evil.example', 'access-control-request-method': 'GET' },
      });
      expect(res.headers['access-control-allow-origin']).toBeUndefined();
      expect(res.headers['access-control-allow-credentials']).toBeUndefined();
    }
  });

  it('429 carries the headers and no-store', async () => {
    const limited = await createTestApp({ rateLimitMax: 1 });
    try {
      await limited.inject({ method: 'GET', url: '/api/problems' });
      const res = await limited.inject({ method: 'GET', url: '/api/problems' });
      expect(res.statusCode).toBe(429);
      expect(res.headers['cache-control']).toBe('no-store');
      expectSecurityHeaders(res.headers);
    } finally {
      await limited.close();
    }
  });
});

describe('500 responses leak nothing', () => {
  it('an unexpected error with SQL and a stack → generic 500 body, logged server-side only', async () => {
    const lines: string[] = [];
    const stream = new Writable({
      write(chunk, _enc, cb) {
        lines.push(String(chunk));
        cb();
      },
    });
    const boom = await buildApp({ logStream: stream, logLevel: 'info' });
    boom.get('/api/__boom', async () => {
      throw new Error('relation "problems" does not exist: SELECT * FROM problems WHERE slug = $1');
    });
    await boom.ready();
    try {
      const res = await boom.inject({ method: 'GET', url: '/api/__boom' });
      expect(res.statusCode).toBe(500);
      expect(res.json()).toEqual({ error: 'internal', message: 'Internal server error' });
      expect(res.body).not.toMatch(/SELECT|relation|stack|at /);
      expect(res.headers['cache-control']).toBe('no-store');
      expectSecurityHeaders(res.headers);
      expect(lines.join('')).toContain('relation \\"problems\\" does not exist');
    } finally {
      await boom.close();
    }
  });
});

describe('logs', () => {
  it('contain none of the secrets a request sent (headers, body), and request ids are sanitised', async () => {
    const secrets = {
      jwt: 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ4In0.c2VjcmV0LXNpZ25hdHVyZQ',
      cookie: 'session=cookie-secret-4f9a',
      apiKey: 'api-key-secret-77d1', // gitleaks:allow (fake value)
      password: 'Passw0rd-secret-91', // gitleaks:allow (fake value)
    };
    const lines: string[] = [];
    const stream = new Writable({
      write(chunk, _enc, cb) {
        lines.push(String(chunk));
        cb();
      },
    });
    const logged = await createTestApp({ logStream: stream, logLevel: 'trace' });
    try {
      for (const [method, url] of [
        ['GET', '/api/problems'],
        ['POST', '/api/problems'],
        ['POST', '/nope'],
        ['GET', '/api/problems/%C0%AF'],
      ] as const) {
        await logged.inject({
          method,
          url,
          headers: {
            authorization: `Bearer ${secrets.jwt}`,
            cookie: secrets.cookie,
            'x-api-key': secrets.apiKey,
            'x-request-id': 'bad\r\nid with spaces and a very long tail '.repeat(4),
            'content-type': 'application/json',
          },
          payload: method === 'POST' ? { password: secrets.password, token: secrets.jwt } : undefined,
        });
      }
      const out = lines.join('');
      expect(out.length).toBeGreaterThan(0);
      for (const s of Object.values(secrets)) expect(out).not.toContain(s);
      expect(out).not.toContain('bad\\r\\nid');
      for (const line of lines) {
        const id = (JSON.parse(line) as { reqId?: string }).reqId;
        if (id !== undefined) expect(id).toMatch(/^[A-Za-z0-9._:-]{1,64}$/);
      }
    } finally {
      await logged.close();
    }
  });

  it('a safe caller x-request-id is echoed; an unsafe one is replaced', async () => {
    const ok = await app.inject({ method: 'GET', url: '/health', headers: { 'x-request-id': 'abc-123' } });
    expect(ok.headers['x-request-id']).toBe('abc-123');
    const bad = await app.inject({ method: 'GET', url: '/health', headers: { 'x-request-id': '<script>' } });
    expect(bad.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
  });
});

describe('nginx (web/nginx.conf): security headers on every response it makes', () => {
  const conf = readFileSync('web/nginx.conf', 'utf8').replace(/#.*$/gm, '');
  const HEADERS = ['X-Content-Type-Options nosniff', 'X-Frame-Options DENY', 'Referrer-Policy'];

  /** Body of each `location ... { }` block (no nested blocks in this file). */
  const locations = [...conf.matchAll(/^\s*location\s+([^{]+)\{([^}]*)\}/gm)].map((m) => ({
    name: m[1]!.trim(),
    body: m[2]!,
  }));
  const serverLevel = conf.replace(/^\s*location\s+[^{]+\{[^}]*\}/gm, '');

  it('sets the full set at server level, so nginx-made errors (400, oversized headers) carry it', () => {
    for (const h of HEADERS) expect(serverLevel).toContain(`add_header ${h}`);
    expect(serverLevel).toContain('include /etc/nginx/stepwise-csp.conf;');
    expect(serverLevel).toContain('server_tokens off;');
  });

  it('every static location that has its own add_header repeats the full set (add_header is not inherited)', () => {
    const statics = locations.filter((l) => !l.body.includes('proxy_pass'));
    expect(statics.map((l) => l.name)).toEqual(['/assets/', '/']);
    for (const l of statics) {
      for (const h of HEADERS) expect(l.body, l.name).toContain(`add_header ${h}`);
      expect(l.body, l.name).toContain('include /etc/nginx/stepwise-csp.conf;');
    }
  });

  it('proxied locations keep the API’s helmet headers once (no duplicate from the server level)', () => {
    const proxied = locations.filter((l) => l.body.includes('proxy_pass'));
    expect(proxied.map((l) => l.name)).toEqual(['/api/', '= /health']);
    for (const l of proxied) {
      // nginx's own 502/504/413 on these paths carry the full set; helmet's copies are hidden so each appears once.
      for (const h of ['X-Content-Type-Options', 'X-Frame-Options', 'Referrer-Policy', 'Content-Security-Policy']) {
        expect(l.body, l.name).toContain(`proxy_hide_header ${h};`);
      }
      for (const h of HEADERS) expect(l.body, l.name).toContain(`add_header ${h}`);
      expect(l.body, l.name).toContain('include /etc/nginx/stepwise-csp.conf;');
    }
  });

  it('assets send one Cache-Control (no `expires`, which adds a second)', () => {
    const assets = locations.find((l) => l.name === '/assets/')!;
    expect(assets.body).not.toMatch(/\bexpires\b/);
    expect(assets.body.match(/add_header Cache-Control/g)).toHaveLength(1);
    expect(conf).not.toMatch(/^\s*expires\b/m);
  });

  it('helmet’s CSP is nginx’s policy minus the script hash: no unsafe-inline, no framing', () => {
    // The directives of buildCsp() in web/vite-csp.ts, with the script hashes left out.
    const src = readFileSync('web/vite-csp.ts', 'utf8');
    const body = src.slice(src.indexOf('export function buildCsp'), src.indexOf("].join('; ')"));
    const nginxPolicy = [...body.matchAll(/"([a-z-]+ [^"]+)"/g)].map((m) => m[1]).join(';');
    expect(nginxPolicy).toContain("default-src 'self'");
    expect(API_CSP).toBe(nginxPolicy);
    expect(API_CSP).not.toContain('unsafe-inline');
    expect(API_CSP).toContain("frame-ancestors 'none'");
  });

  it('a 414 (forged long deep link) is served the app with the same headers, not nginx’s bare page', () => {
    expect(serverLevel).toContain('error_page 414 /index.html;');
  });
});
