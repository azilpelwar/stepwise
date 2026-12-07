import net from 'node:net';
import type { AddressInfo } from 'node:net';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app.js';
import { loadConfig } from '../src/config.js';
import { createTestApp } from './helpers/app.js';
import { resetDb } from './helpers/db.js';

/** Regression tests for the S11 red-team findings (docs/REDTEAM.md). */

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
    expect(loadConfig({ TRUST_PROXY: '10.0.0.0/8' }).TRUST_PROXY).toBe('10.0.0.0/8');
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

  it('elsewhere → 400 bad_request in the API shape, without echoing the URL', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/%C0%AF' });
    expect(res.statusCode).toBe(400);
    expect(res.json()).toEqual({ error: 'bad_request', message: 'Request is not valid' });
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
