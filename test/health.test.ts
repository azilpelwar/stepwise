import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestApp } from './helpers/app.js';
import { resetDb } from './helpers/db.js';

let app: FastifyInstance;

beforeAll(async () => {
  await resetDb();
  app = await createTestApp();
});

afterAll(async () => {
  await app.close();
});

describe('GET /health', () => {
  it('returns 200 with exactly {"status":"ok"} as JSON', async () => {
    const res = await app.inject({ method: 'GET', url: '/health' });
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toBe('application/json; charset=utf-8');
    expect(res.body).toBe('{"status":"ok"}');
  });

  it('answers HEAD with 200 and no body', async () => {
    const res = await app.inject({ method: 'HEAD', url: '/health' });
    expect(res.statusCode).toBe(200);
    expect(res.body).toBe('');
  });

  it('sends no cache headers', async () => {
    const res = await app.inject({ method: 'GET', url: '/health' });
    expect(res.headers['cache-control']).toBeUndefined();
  });

  it('returns 405 with Allow for POST, without parsing the body', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/health',
      headers: { 'content-type': 'application/json' },
      payload: '{not json',
    });
    expect(res.statusCode).toBe(405);
    expect(res.headers.allow).toBe('GET, HEAD');
    expect(res.json()).toEqual({ error: 'method_not_allowed', message: 'Method not allowed' });
  });

  it.each(['PUT', 'PATCH', 'DELETE', 'OPTIONS'] as const)('returns 405 for %s', async (method) => {
    const res = await app.inject({ method, url: '/health' });
    expect(res.statusCode).toBe(405);
    expect(res.json()).toEqual({ error: 'method_not_allowed', message: 'Method not allowed' });
  });
});

describe('unknown routes', () => {
  it.each(['/nope', '/api/nope', '/api/health'])('GET %s returns 404 in the spec error shape', async (url) => {
    const res = await app.inject({ method: 'GET', url });
    expect(res.statusCode).toBe(404);
    expect(res.headers['content-type']).toBe('application/json; charset=utf-8');
    expect(res.json()).toEqual({ error: 'not_found', message: 'Route not found' });
  });

  it('returns 404 (not 405) for POST to an unknown route', async () => {
    const res = await app.inject({ method: 'POST', url: '/api/nope' });
    expect(res.statusCode).toBe(404);
    expect(res.json()).toEqual({ error: 'not_found', message: 'Route not found' });
  });
});

describe('hardening', () => {
  it('echoes a safe x-request-id and replaces an unsafe one', async () => {
    const ok = await app.inject({ method: 'GET', url: '/health', headers: { 'x-request-id': 'abc-123' } });
    expect(ok.headers['x-request-id']).toBe('abc-123');
    const bad = await app.inject({ method: 'GET', url: '/health', headers: { 'x-request-id': 'a b\nc' } });
    expect(bad.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('sets helmet security headers', async () => {
    const res = await app.inject({ method: 'GET', url: '/health' });
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-frame-options']).toBeDefined();
  });

  it('sends no CORS allow-origin header to a cross-origin caller', async () => {
    const res = await app.inject({ method: 'GET', url: '/health', headers: { origin: 'https://evil.example' } });
    expect(res.headers['access-control-allow-origin']).toBeUndefined();
  });
});

describe('rate limit', () => {
  let limited: FastifyInstance;
  beforeAll(async () => {
    limited = await createTestApp({ rateLimitMax: 2 });
  });
  afterAll(async () => {
    await limited.close();
  });

  it('returns 429 rate_limited with no-store once the limit is used up', async () => {
    const headers = { 'x-forwarded-for': '203.0.113.9' };
    await limited.inject({ method: 'GET', url: '/health', headers });
    await limited.inject({ method: 'GET', url: '/health', headers });
    const res = await limited.inject({ method: 'GET', url: '/health', headers });
    expect(res.statusCode).toBe(429);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.json()).toEqual({ error: 'rate_limited', message: 'Too many requests' });
  });
});
