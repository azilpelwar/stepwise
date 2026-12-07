import { readFileSync } from 'node:fs';
import net from 'node:net';
import type { AddressInfo } from 'node:net';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { buildApp } from '../src/app.js';
import { loadConfig } from '../src/config.js';
import { frameworkErrorHandler } from '../src/plugins/error-handler.js';
import { createTestApp } from './helpers/app.js';
import { resetDb } from './helpers/db.js';

/** Regression tests for the red-team findings (S11 and S28, docs/REDTEAM.md). */

const NOT_FOUND = { error: 'not_found', message: 'Problem not found' };

describe('rate-limit key with forged X-Forwarded-For (RT-1)', () => {
  let app: FastifyInstance;
  beforeAll(async () => {
    app = await createTestApp({ rateLimitMax: 3 });
  });
  afterAll(async () => {
    await app.close();
  });

  const hit = (remoteAddress: string, xff: string) =>
    app.inject({ method: 'GET', url: '/health', remoteAddress, headers: { 'x-forwarded-for': xff } });

  it('a public client calling the API port directly cannot reset its limit by forging X-Forwarded-For', async () => {
    const codes: number[] = [];
    for (let i = 0; i < 5; i++) codes.push((await hit('198.51.100.20', `10.0.0.${i}`)).statusCode);
    expect(codes).toEqual([200, 200, 200, 429, 429]);
  });

  it('behind nginx (private peer) the key is the address nginx appended, not a forged left-most entry', async () => {
    const codes: number[] = [];
    for (let i = 0; i < 5; i++) codes.push((await hit('172.18.0.3', `10.9.9.${i}, 203.0.113.50`)).statusCode);
    expect(codes).toEqual([200, 200, 200, 429, 429]);
  });

  it('different real clients behind nginx keep separate limits', async () => {
    const res = await hit('172.18.0.3', '203.0.113.51');
    expect(res.statusCode).toBe(200);
  });

  it('trusts only loopback and private ranges by default; TRUST_PROXY can change it', () => {
    expect(loadConfig({}).TRUST_PROXY).toBe('loopback,linklocal,uniquelocal');
    expect(loadConfig({ TRUST_PROXY: 'true' }).TRUST_PROXY).toBe(true);
    expect(loadConfig({ TRUST_PROXY: 'false' }).TRUST_PROXY).toBe(false);
    expect(loadConfig({ TRUST_PROXY: '10.0.0.0/8' }).TRUST_PROXY).toBe('10.0.0.0/8');
  });

  it('accepts a hop count for TRUST_PROXY as a number; the app boots and fails closed (keys on the peer)', async () => {
    expect(loadConfig({ TRUST_PROXY: '1' }).TRUST_PROXY).toBe(1);
    expect(loadConfig({ TRUST_PROXY: '2' }).TRUST_PROXY).toBe(2);
    const hops = await createTestApp({ rateLimitMax: 2, trustProxy: loadConfig({ TRUST_PROXY: '1' }).TRUST_PROXY });
    const codes: number[] = [];
    for (let i = 0; i < 3; i++) {
      const res = await hops.inject({
        method: 'GET',
        url: '/health',
        remoteAddress: '172.30.240.10',
        headers: { 'x-forwarded-for': `203.0.113.${i}` },
      });
      codes.push(res.statusCode);
    }
    await hops.close();
    expect(codes).toEqual([200, 200, 429]);
  });
});

describe('rate-limit key when only nginx is trusted (TRUST_PROXY = one address, as in docker-compose.yml)', () => {
  let app: FastifyInstance;
  beforeAll(async () => {
    app = await createTestApp({ rateLimitMax: 3, trustProxy: '172.30.240.10' });
  });
  afterAll(async () => {
    await app.close();
  });

  const hit = (remoteAddress: string, xff: string) =>
    app.inject({ method: 'GET', url: '/health', remoteAddress, headers: { 'x-forwarded-for': xff } });

  it('a private peer that is not nginx (Docker NAT) cannot reset its limit with forged entries', async () => {
    const codes: number[] = [];
    for (let i = 0; i < 5; i++) codes.push((await hit('172.18.0.3', `10.9.9.${i}, 172.18.0.1`)).statusCode);
    expect(codes).toEqual([200, 200, 200, 429, 429]);
  });

  it('requests from nginx are keyed on the address nginx sends, one bucket per client', async () => {
    const codes: number[] = [];
    for (let i = 0; i < 5; i++) codes.push((await hit('172.30.240.10', '203.0.113.60')).statusCode);
    expect(codes).toEqual([200, 200, 200, 429, 429]);
    expect((await hit('172.30.240.10', '203.0.113.61')).statusCode).toBe(200);
  });
});

describe('deployment config (RT-1)', () => {
  const read = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

  it('nginx overwrites X-Forwarded-For with its peer address in every proxied location', () => {
    const conf = read('web/nginx.conf');
    const proxied = conf.match(/proxy_pass /g)?.length ?? 0;
    expect(proxied).toBeGreaterThan(0);
    expect(conf.match(/proxy_set_header X-Forwarded-For \$remote_addr;/g)?.length).toBe(proxied);
    expect(conf).not.toContain('$proxy_add_x_forwarded_for');
  });

  it('nginx trusts X-Forwarded-For only from HOST_PROXY_CIDR, right-most untrusted entry (A-2, NFR-7)', () => {
    const conf = read('web/nginx.conf').replace(/#.*$/gm, '');
    expect(conf).toMatch(/^\s*set_real_ip_from \$\{HOST_PROXY_CIDR\};$/m);
    expect(conf).toMatch(/^\s*real_ip_header X-Forwarded-For;$/m);
    expect(conf).toMatch(/^\s*real_ip_recursive on;$/m);
    expect(conf.match(/set_real_ip_from/g)).toHaveLength(1);
    // The only envsubst placeholders are HOST_PROXY_*; nginx's own variables are written without braces.
    expect([...conf.matchAll(/\$\{(\w+)\}/g)].map((m) => m[1])).toEqual(['HOST_PROXY_CIDR']);
  });

  it('web/Dockerfile renders nginx.conf as an envsubst template limited to HOST_PROXY_* with a non-empty default', () => {
    const dockerfile = read('web/Dockerfile').replace(/#.*$/gm, '');
    expect(dockerfile).toContain('COPY nginx.conf /etc/nginx/templates/default.conf.template');
    expect(dockerfile).not.toContain('/etc/nginx/conf.d/default.conf');
    expect(dockerfile).toMatch(/^ENV NGINX_ENVSUBST_FILTER=\^HOST_PROXY_$/m);
    expect(dockerfile).toMatch(/^ENV HOST_PROXY_CIDR=\d+\.\d+\.\d+\.\d+\/32$/m);
  });

  it('docker-compose.yml defaults HOST_PROXY_CIDR to its network gateway, never empty', () => {
    const compose = read('docker-compose.yml');
    const subnet = /subnet: (\d+\.\d+\.\d+)\.0\/24/.exec(compose)?.[1];
    expect(subnet).toBeDefined();
    expect(compose).toContain(`HOST_PROXY_CIDR: \${HOST_PROXY_CIDR:-${subnet}.1/32}`);
    expect(read('web/Dockerfile')).toContain(`ENV HOST_PROXY_CIDR=${subnet}.1/32`);
  });

  it('nginx request-line buffer lets realistic long /api URLs reach the app but stays under Node’s 16 KB header cap (A-5)', () => {
    const conf = read('web/nginx.conf').replace(/#.*$/gm, '');
    const m = /^\s*large_client_header_buffers (\d+) (\d+)k;$/m.exec(conf);
    expect(m).not.toBeNull();
    const kb = Number(m![2]);
    expect(kb * 1024).toBeGreaterThan(9000 + 100); // the hardening probe's 9 KB slug reaches the app
    expect(kb * 1024 + 1024).toBeLessThanOrEqual(16 * 1024); // URL + nginx's proxy headers < Node's maxHeaderSize
  });

  it('docker-compose.yml trusts exactly the web service’s fixed address', () => {
    const compose = read('docker-compose.yml');
    const ip = /ipv4_address: (\S+)/.exec(compose)?.[1];
    expect(ip).toMatch(/^\d+\.\d+\.\d+\.\d+$/);
    expect(compose).toContain(`TRUST_PROXY: ${ip}`);
  });
});

describe('/health keeps its own rate-limit bucket (RT-9, S28)', () => {
  let app: FastifyInstance;
  beforeAll(async () => {
    app = await createTestApp({ rateLimitMax: 3 });
  });
  afterAll(async () => {
    await app.close();
  });

  it('answers 200 {"status":"ok"} (FR-56) after the same client used up its /api limit', async () => {
    const remoteAddress = '198.51.100.80';
    const codes: number[] = [];
    for (let i = 0; i < 4; i++) {
      codes.push((await app.inject({ method: 'GET', url: '/api/nope', remoteAddress })).statusCode);
    }
    // The unknown-route 404 is rate limited like every /api route and needs no database.
    expect(codes).toEqual([404, 404, 404, 429]);
    const health = await app.inject({ method: 'GET', url: '/health', remoteAddress });
    expect(health.statusCode).toBe(200);
    expect(health.body).toBe('{"status":"ok"}');
  });

  it('is still rate limited on its own (same limit, per client)', async () => {
    const remoteAddress = '198.51.100.81';
    const codes: number[] = [];
    for (let i = 0; i < 4; i++) {
      codes.push((await app.inject({ method: 'GET', url: '/health', remoteAddress })).statusCode);
    }
    expect(codes).toEqual([200, 200, 200, 429]);
    expect((await app.inject({ method: 'GET', url: '/api/nope', remoteAddress })).statusCode).toBe(404);
  });
});

describe('URLs with invalid percent-encoding (RT-2)', () => {
  let app: FastifyInstance;
  beforeAll(async () => {
    await resetDb();
    app = await createTestApp();
  });
  afterAll(async () => {
    await app.close();
  });

  it.each(['%C0%AF', '%ff%fe', '%E0%A4%A', 'two-sum%'])(
    '/api/problems/%s → the FR-57 404 body, not Fastify’s',
    async (slug) => {
      const res = await app.inject({ method: 'GET', url: `/api/problems/${slug}` });
      expect(res.statusCode).toBe(404);
      expect(res.json()).toEqual(NOT_FOUND);
      expect(res.headers['content-type']).toBe('application/json; charset=utf-8');
      expect(res.body).not.toContain('FST_ERR');
    },
  );

  it('goes through every hook: Cache-Control (FR-58), helmet, request id and rate-limit headers', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/problems/%C0%AF' });
    expect(res.statusCode).toBe(404);
    expect(res.json()).toEqual(NOT_FOUND);
    expect(res.headers['cache-control']).toBe('public, max-age=300');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-request-id']).toBeTruthy();
    expect(res.headers['x-ratelimit-limit']).toBeDefined();
  });

  it('a slug longer than the router’s parameter limit gets the FR-57 404 through the same pipeline', async () => {
    const res = await app.inject({ method: 'GET', url: `/api/problems/${'a'.repeat(150)}` });
    expect(res.statusCode).toBe(404);
    expect(res.json()).toEqual(NOT_FOUND);
    expect(res.headers['cache-control']).toBe('public, max-age=300');
  });

  it('elsewhere → the normal 404 in the API shape, without echoing the URL', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/%C0%AF?x=1' });
    expect(res.statusCode).toBe(404);
    expect(res.json()).toEqual({ error: 'not_found', message: 'Route not found' });
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.body).not.toContain('C0');
  });

  it('is rate limited like any other request', async () => {
    const limited = await createTestApp({ rateLimitMax: 2 });
    const codes: number[] = [];
    for (let i = 0; i < 3; i++) codes.push((await limited.inject({ method: 'GET', url: '/api/%C0%AF' })).statusCode);
    const last = await limited.inject({ method: 'GET', url: '/api/no-such-route' });
    await limited.close();
    expect([...codes, last.statusCode]).toEqual([404, 404, 429, 429]);
    expect(last.json()).toEqual({ error: 'rate_limited', message: 'Too many requests' });
    expect(last.headers['cache-control']).toBe('no-store');
  });
});

describe('frameworkErrors fallback', () => {
  const reply = () => {
    const r = { status: 0, headers: {} as Record<string, string>, body: undefined as unknown };
    const api = {
      header: (k: string, v: string) => ((r.headers[k] = v), api),
      status: (s: number) => ((r.status = s), api),
      type: () => api,
      send: (b: unknown) => ((r.body = b), api),
    };
    return { r, api };
  };
  const req = (url: string) => ({ url, log: { error: vi.fn() } });

  it('maps a bad URL under /api/problems/ to the FR-57 404 and other bad URLs to 400', () => {
    const a = reply();
    frameworkErrorHandler({ code: 'FST_ERR_BAD_URL' } as never, req('/api/problems/%C0') as never, a.api as never);
    expect([a.r.status, a.r.body]).toEqual([404, NOT_FOUND]);
    const b = reply();
    frameworkErrorHandler({ code: 'FST_ERR_MAX_PARAM_LENGTH' } as never, req('/x') as never, b.api as never);
    expect([b.r.status, b.r.body]).toEqual([400, { error: 'bad_request', message: 'Request is not valid' }]);
  });

  it('maps any other framework error to a logged 500 internal with no-store', () => {
    const a = reply();
    const rq = req('/api/problems');
    frameworkErrorHandler({ code: 'FST_ERR_ASYNC_CONSTRAINT' } as never, rq as never, a.api as never);
    expect(a.r.status).toBe(500);
    expect(a.r.body).toEqual({ error: 'internal', message: 'Internal server error' });
    expect(a.r.headers['cache-control']).toBe('no-store');
    expect(rq.log.error).toHaveBeenCalled();
  });
});

describe('shutdown (RT-3)', () => {
  it('a request pipelined behind an in-flight one while closing is served, not answered with Fastify’s 503 body', async () => {
    const app = await buildApp();
    app.get('/test-slow', async () => {
      await new Promise((r) => setTimeout(r, 300));
      return { slow: true };
    });
    await app.listen({ port: 0, host: '127.0.0.1' });
    const { port } = app.server.address() as AddressInfo;
    const socket = net.connect(port, '127.0.0.1');
    let raw = '';
    socket.on('data', (c: Buffer) => (raw += c.toString()));
    const ended = new Promise((r) => socket.on('close', r));
    await new Promise((r) => socket.on('connect', r));
    // A kept-alive connection is busy with a slow request; the server starts closing; a second request arrives on it.
    socket.write('GET /test-slow HTTP/1.1\r\nHost: x\r\n\r\n');
    await new Promise((r) => setTimeout(r, 100));
    const closing = app.close();
    await new Promise((r) => setTimeout(r, 20));
    socket.write('GET /health HTTP/1.1\r\nHost: x\r\n\r\n');
    await Promise.race([ended, new Promise((r) => setTimeout(r, 3000))]);
    socket.destroy();
    await closing;
    expect(raw).toContain('{"slow":true}');
    expect(raw).not.toContain('Service Unavailable');
    expect(raw).toContain('{"status":"ok"}');
  });
});
