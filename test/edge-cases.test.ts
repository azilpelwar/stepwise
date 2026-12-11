/**
 * Edge cases a client hits on the real content (all 13 published problems, SPEC.md §9), beyond the exact-shape tests
 * in catalog.test.ts that run on the Two Sum fixture: per-problem contract invariants, empty example inputs (EC-7),
 * the optional watchOut (EC-21), URL variants, conditional GETs and parallel reads.
 */
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestApp } from './helpers/app.js';
import { seedRealContent } from './helpers/content.js';
import { resetDb } from './helpers/db.js';

let app: FastifyInstance;

const SLUGS = [
  'two-sum',
  'valid-parentheses',
  'best-time-to-buy-and-sell-stock',
  'longest-substring-without-repeating-characters',
  'search-in-rotated-sorted-array',
  'reverse-linked-list',
  'invert-binary-tree',
  'number-of-islands',
  'course-schedule',
  'climbing-stairs',
  'longest-common-subsequence',
  'merge-intervals',
  'top-k-frequent-elements',
];
const NOT_FOUND = { error: 'not_found', message: 'Problem not found' };

beforeAll(async () => {
  await resetDb();
  await seedRealContent();
  app = await createTestApp();
});

afterAll(async () => {
  await app.close();
});

const get = (url: string, headers: Record<string, string> = {}) => app.inject({ method: 'GET', url, headers });
const chars = (s: string) => [...s].length;

describe('GET /api/problems on the real content', () => {
  it('lists all 13 problems once each, and the pattern counts add up to 13', async () => {
    const list = (await get('/api/problems')).json() as { slug: string; approachCount: number }[];
    expect(list.map((p) => p.slug).sort()).toEqual([...SLUGS].sort());
    const patterns = (await get('/api/patterns')).json() as { problemCount: number }[];
    expect(patterns.reduce((n, p) => n + p.problemCount, 0)).toBe(13);
    for (const p of list) expect(p.approachCount).toBeGreaterThanOrEqual(1);
  });

  it('ignores pagination-style query parameters (the list is unpaginated, FR-54): same body and ETag', async () => {
    const plain = await get('/api/problems');
    for (const q of ['?limit=0', '?limit=1000', '?offset=-1', '?offset=999', '?limit=abc&offset=%00']) {
      const res = await get(`/api/problems${q}`);
      expect(res.statusCode).toBe(200);
      expect(res.body).toBe(plain.body);
      expect(res.headers.etag).toBe(plain.headers.etag);
    }
  });
});

describe('GET /api/problems/:slug on every published problem', () => {
  it.each(SLUGS)('%s keeps the contract: lengths, examples, one default approach, three languages', async (slug) => {
    const res = await get(`/api/problems/${slug}`);
    expect(res.statusCode).toBe(200);
    const p = res.json();
    expect(p.slug).toBe(slug);
    expect(p.leetcodeUrl).toBe(`https://leetcode.com/problems/${slug}/`);
    expect(chars(p.summary)).toBeLessThanOrEqual(600);
    expect(chars(p.hint)).toBeLessThanOrEqual(160);
    // watchOut is optional (EC-21): a string of at most 140 characters, or null; never "" or missing.
    expect('watchOut' in p).toBe(true);
    if (p.watchOut !== null) expect(chars(p.watchOut)).toBeGreaterThan(0);
    if (p.watchOut !== null) expect(chars(p.watchOut)).toBeLessThanOrEqual(140);

    expect(p.examples.map((e: { idx: number }) => e.idx)).toEqual([1, 2, 3]);
    expect(p.examples[0].label).toBe('Example 1');
    expect(p.examples[1].label).toBe('Example 2');
    expect(p.examples[2].label).toMatch(/^Edge: \S/);
    const inputNames = p.io.inputs.map((i: { name: string }) => i.name);
    for (const e of p.examples) {
      expect(Object.keys(e.input)).toEqual(inputNames);
      expect(e.expected).not.toBeUndefined();
      expect(e.scenario.title.length).toBeGreaterThan(0);
    }

    expect(p.approaches.length).toBeGreaterThanOrEqual(1);
    expect(p.approaches.length).toBeLessThanOrEqual(3);
    expect(p.approaches.filter((a: { isDefault: boolean }) => a.isDefault)).toHaveLength(1);
    expect(new Set(p.approaches.map((a: { key: string }) => a.key)).size).toBe(p.approaches.length);
    for (const a of p.approaches) {
      expect(a.key).toMatch(/^[a-z0-9-]+$/);
      expect(Object.keys(a.snippets)).toEqual(['python', 'javascript', 'typescript']);
      for (const lang of ['python', 'javascript', 'typescript']) {
        const lines = a.snippets[lang].lines as { steps: string[] }[];
        expect(lines.length).toBeGreaterThan(0);
        // EN-12: every snippet has an init step and a return step for the player to highlight.
        const steps = lines.flatMap((l) => l.steps);
        expect(steps).toContain('init');
        expect(steps).toContain('return');
      }
    }
    // Nothing internal leaks (content hash, db ids, timestamps). The one `"id"` is the public id from content
    // (D-057), first in the body; any other `"id":` would be a database id.
    expect(res.body).not.toMatch(/content_hash|contentHash|public_id|publicId|created_at|createdAt/);
    expect(res.body.match(/"id":/g)).toHaveLength(1);
    expect(res.body.startsWith(`{"id":${p.id},`)).toBe(true);
  });

  it.each([
    ['longest-substring-without-repeating-characters', 's'],
    ['reverse-linked-list', 'head'],
    ['invert-binary-tree', 'root'],
    ['course-schedule', 'prerequisites'],
  ])('%s serves an empty example input as an empty value, not null (EC-7)', async (slug, field) => {
    const p = (await get(`/api/problems/${slug}`)).json();
    const empties = p.examples.filter((e: { input: Record<string, unknown> }) => {
      const v = e.input[field];
      return v === '' || (Array.isArray(v) && v.length === 0);
    });
    // Each of these problems has an empty edge example in SPEC.md §9 (s="", head=[], root=[], prerequisites=[]).
    expect(empties.length).toBeGreaterThanOrEqual(1);
    for (const e of p.examples) expect(e.input[field]).not.toBeNull();
  });

  it('gives each problem its own ETag, and a problem ETag never answers 304 for another problem', async () => {
    const tags = new Map<string, string>();
    for (const slug of SLUGS) tags.set(slug, (await get(`/api/problems/${slug}`)).headers.etag as string);
    expect(new Set(tags.values()).size).toBe(13);
    const other = await get('/api/problems/valid-parentheses', { 'if-none-match': tags.get('two-sum')! });
    expect(other.statusCode).toBe(200);
  });

  it('answers 50 parallel reads of the same problem identically', async () => {
    const res = await Promise.all(Array.from({ length: 50 }, () => get('/api/problems/course-schedule')));
    expect(new Set(res.map((r) => r.statusCode))).toEqual(new Set([200]));
    expect(new Set(res.map((r) => r.body)).size).toBe(1);
    expect(new Set(res.map((r) => r.headers.etag)).size).toBe(1);
  });

  it('a query string on a problem does not change the body or ETag', async () => {
    const plain = await get('/api/problems/two-sum');
    const q = await get('/api/problems/two-sum?view=solution&lang=cobol&in=%%%');
    expect(q.statusCode).toBe(200);
    expect(q.body).toBe(plain.body);
    expect(q.headers.etag).toBe(plain.headers.etag);
  });

  it.each([
    ['trailing slash', '/api/problems/two-sum/'],
    ['empty slug', '/api/problems/'],
    ['double slash', '/api/problems//two-sum'],
    ['trailing space', '/api/problems/two-sum%20'],
    ['encoded slash', '/api/problems/two-sum%2F'],
    ['zero-width space', '/api/problems/%E2%80%8Btwo-sum'],
    ['dash only', '/api/problems/-'],
    // Stepwise ids are its own numbers (D-057), not LeetCode's: LCS is LeetCode 1143, Stepwise 13.
    ['LeetCode number', '/api/problems/1143'],
    ['id with a leading zero', '/api/problems/01'],
    ['id zero', '/api/problems/0'],
    ['id too long', '/api/problems/10000'],
    ['whitespace only', '/api/problems/%20%20'],
  ])('returns the FR-57 404 for a near-miss slug (%s)', async (_name, url) => {
    const res = await get(url);
    expect(res.statusCode).toBe(404);
    expect(res.json()).toEqual(NOT_FOUND);
  });

  it('route paths are case-sensitive: /API/problems is an unknown route', async () => {
    const res = await get('/API/problems');
    expect(res.statusCode).toBe(404);
    expect(res.json()).toEqual({ error: 'not_found', message: 'Route not found' });
  });

  it('an If-None-Match that only differs in case or quoting does not match (strong ETag)', async () => {
    const etag = (await get('/api/problems/two-sum')).headers.etag as string;
    for (const tag of [etag.toUpperCase(), etag.replace(/"/g, ''), `"${etag}"`, '""', 'garbage']) {
      expect((await get('/api/problems/two-sum', { 'if-none-match': tag })).statusCode).toBe(200);
    }
  });
});
