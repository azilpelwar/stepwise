import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { lineText } from '../src/content/tokenize.js';
import { pool } from '../src/db/pool.js';
import { createTestApp } from './helpers/app.js';
import { seedFixtureContent } from './helpers/content.js';
import { resetDb } from './helpers/db.js';

let app: FastifyInstance;

beforeAll(async () => {
  await resetDb();
  await seedFixtureContent();
  app = await createTestApp();
});

afterAll(async () => {
  await app.close();
});

const get = (url: string, headers: Record<string, string> = {}) => app.inject({ method: 'GET', url, headers });
const NOT_FOUND = { error: 'not_found', message: 'Problem not found' };

describe('GET /api/patterns', () => {
  it('returns only patterns that have problems, with the exact shape', async () => {
    const res = await get('/api/patterns');
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toBe('application/json; charset=utf-8');
    expect(res.json()).toEqual([
      {
        slug: 'arrays-hashing',
        name: 'Arrays & Hashing',
        description: 'Count, look up and group values in one pass by remembering what you have already seen.',
        sortOrder: 1,
        problemCount: 1,
      },
    ]);
    expect(Object.keys(res.json()[0])).toEqual(['slug', 'name', 'description', 'sortOrder', 'problemCount']);
  });

  it('orders by sortOrder and counts problems per pattern', async () => {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      // A temporary second problem in a later pattern, inside a transaction the test rolls back.
      await client.query(
        `INSERT INTO problems (slug, lc_number, title, difficulty, pattern_slug, sort_order, summary, hint, io,
                               constraints, leetcode_url, content_hash, public_id)
         VALUES ('tmp', 99999, 'Tmp', 'easy', 'graphs', 1, 's', 'h', '{}', '{}', 'u', 'x', 9999)`,
      );
      const { listPatterns } = await import('../src/modules/catalog/repo.js');
      const rows = await listPatterns(client);
      expect(rows.map((r) => [r.slug, r.problemCount])).toEqual([
        ['arrays-hashing', 1],
        ['graphs', 1],
      ]);
    } finally {
      await client.query('ROLLBACK');
      client.release();
    }
  });
});

describe('GET /api/problems', () => {
  it('returns the catalogue rows with the exact shape', async () => {
    const res = await get('/api/problems');
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual([
      {
        id: 1,
        slug: 'two-sum',
        lcNumber: 1,
        title: 'Two Sum',
        difficulty: 'easy',
        pattern: 'arrays-hashing',
        sortOrder: 1,
        approachCount: 2,
        scenarioTitle: 'Spend a gift card exactly',
      },
    ]);
  });

  it('orders by pattern sortOrder, then problem sortOrder, then lcNumber (FR-45)', async () => {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const insert = (slug: string, lc: number, pattern: string, order: number) =>
        client.query(
          `INSERT INTO problems (slug, lc_number, title, difficulty, pattern_slug, sort_order, summary, hint, io,
                                 constraints, leetcode_url, content_hash, public_id)
           VALUES ($1, $2, $1, 'easy', $3, $4, 's', 'h', '{}', '{}', 'u', 'x', $2)`,
          [slug, lc, pattern, order],
        );
      await insert('dp-one', 900, 'dynamic-programming', 1);
      await insert('graph-two', 800, 'graphs', 2);
      await insert('graph-one', 801, 'graphs', 1);
      await insert('hash-two', 2, 'arrays-hashing', 2);
      const { listProblems } = await import('../src/modules/catalog/repo.js');
      const rows = await listProblems(client);
      expect(rows.map((r) => r.slug)).toEqual(['two-sum', 'hash-two', 'graph-one', 'graph-two', 'dp-one']);
    } finally {
      await client.query('ROLLBACK');
      client.release();
    }
  });
});

describe('GET /api/problems/:slug', () => {
  it('returns the full problem with every field in docs/API.md', async () => {
    const res = await get('/api/problems/two-sum');
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toBe('application/json; charset=utf-8');
    const p = res.json();
    expect(Object.keys(p)).toEqual([
      'id',
      'slug',
      'lcNumber',
      'title',
      'difficulty',
      'pattern',
      'leetcodeUrl',
      'summary',
      'hint',
      'watchOut',
      'io',
      'constraints',
      'examples',
      'approaches',
    ]);
    expect(p).toMatchObject({
      id: 1,
      slug: 'two-sum',
      lcNumber: 1,
      title: 'Two Sum',
      difficulty: 'easy',
      pattern: { slug: 'arrays-hashing', name: 'Arrays & Hashing' },
      leetcodeUrl: 'https://leetcode.com/problems/two-sum/',
      hint: "For each number, what single value would complete the target? How quickly can you tell whether you've already seen it?",
      watchOut: 'You may not use the same element twice.',
      io: {
        inputs: [
          { name: 'nums', type: 'int[]', description: 'The numbers to search.' },
          { name: 'target', type: 'int', description: 'The sum the pair must reach.' },
        ],
        output: { type: 'int[]', description: 'The two indices, in any order.' },
      },
    });
    expect([...p.summary].length).toBeLessThanOrEqual(600);
    expect(p.constraints).toHaveLength(3);
  });

  it('returns exactly 3 examples with scenarios, inputs in io order', async () => {
    const p = (await get('/api/problems/two-sum')).json();
    expect(p.examples).toHaveLength(3);
    expect(p.examples[0]).toEqual({
      idx: 1,
      label: 'Example 1',
      input: { nums: [3, 8, 11, 5], target: 13 },
      expected: [1, 3],
      scenario: {
        icon: 'gift',
        title: 'Spend a gift card exactly',
        story: 'You have a $13 gift card and want two different items that use it up exactly.',
        names: { nums: ['Pens', 'Notebook', 'Mug', 'Socks'] },
        mapping: [
          ['nums', 'item prices'],
          ['target', 'gift card value'],
          ['answer', 'the two items to buy'],
        ],
        narration: {
          goal: 'Find two different items whose prices add up to $13.',
          answer: 'Buy the Notebook and the Socks: return [1, 3]. Either order is fine.',
          watchOut: "Each item counts once: one position can't be both halves of the pair.",
        },
      },
    });
    expect(Object.keys(p.examples[0].scenario)).toEqual(['icon', 'title', 'story', 'names', 'mapping', 'narration']);
    expect(
      p.examples.map((e: { idx: number; label: string; expected: unknown }) => [e.idx, e.label, e.expected]),
    ).toEqual([
      [1, 'Example 1', [1, 3]],
      [2, 'Example 2', [1, 2]],
      [3, 'Edge: duplicate values', [0, 1]],
    ]);
    expect(p.examples[1].scenario.names.nums).toEqual(['Fee', 'Deposit', 'Interest', 'Transfer']);
    expect(p.examples[2].scenario.names.nums).toEqual(['Ana', 'Ben']);
    for (const e of p.examples) expect(Object.keys(e.input)).toEqual(['nums', 'target']);
  });

  it('returns the approaches in order with exactly one default and three languages', async () => {
    const p = (await get('/api/problems/two-sum')).json();
    expect(p.approaches.map((a: { key: string; isDefault: boolean }) => [a.key, a.isDefault])).toEqual([
      ['brute-force', false],
      ['hash-map', true],
    ]);
    const hm = p.approaches[1];
    expect(hm).toMatchObject({ name: 'Hash map', time: 'O(n)', space: 'O(n)' });
    expect(Object.keys(hm)).toEqual([
      'key',
      'name',
      'isDefault',
      'insight',
      'time',
      'space',
      'timeWhy',
      'spaceWhy',
      'snippets',
    ]);
    for (const a of p.approaches) {
      expect(Object.keys(a.snippets).sort()).toEqual(['javascript', 'python', 'typescript']);
      for (const s of Object.values(a.snippets) as Array<Record<string, unknown>>) {
        expect(Object.keys(s)).toEqual(['lines', 'helpers', 'definitions']);
        expect(s.helpers).toBeNull();
        expect(s.definitions).toBeNull();
      }
    }
  });

  it('serves code with markers stripped, tokens classified and step keys on the right lines (FR-59, EN-12)', async () => {
    const p = (await get('/api/problems/two-sum')).json();
    const py = p.approaches[1].snippets.python;
    expect(py.lines.map(lineText)).toEqual([
      'class Solution:',
      '    def twoSum(self, nums: List[int], target: int) -> List[int]:',
      '        seen = {}',
      '        for i, num in enumerate(nums):',
      '            need = target - num',
      '            if need in seen:',
      '                return [seen[need], i]',
      '            seen[num] = i',
      '        return []',
    ]);
    expect(py.lines.map((l: { steps: string[] }) => l.steps)).toEqual([
      [],
      [],
      ['init'],
      ['loop'],
      ['compute-need'],
      ['lookup'],
      ['return'],
      ['insert'],
      [],
    ]);
    expect(py.lines[4].tokens).toEqual([
      { t: 'ws', v: '            ' },
      { t: 'id', v: 'need' },
      { t: 'ws', v: ' ' },
      { t: 'punct', v: '=' },
      { t: 'ws', v: ' ' },
      { t: 'id', v: 'target' },
      { t: 'ws', v: ' ' },
      { t: 'punct', v: '-' },
      { t: 'ws', v: ' ' },
      { t: 'id', v: 'num' },
    ]);
    const ts = p.approaches[1].snippets.typescript;
    expect(lineText(ts.lines[0])).toBe('function twoSum(nums: number[], target: number): number[] {');
    expect(ts.lines[3].steps).toEqual(['loop']);
    const js = p.approaches[0].snippets.javascript;
    expect(js.lines.map((l: { steps: string[] }) => l.steps)).toEqual([
      [],
      ['init'],
      ['loop-i'],
      ['check'],
      ['check'],
      ['return'],
      [],
      [],
      [],
      [],
      [],
    ]);
    const all = JSON.stringify(p.approaches);
    expect(all).not.toContain('#@');
    expect(all).not.toContain('//@');
    for (const a of p.approaches) {
      for (const s of Object.values(a.snippets) as Array<{
        lines: Array<{ tokens: Array<{ t: string; v: string }> }>;
      }>) {
        for (const l of s.lines) {
          for (const tok of l.tokens) expect(['kw', 'num', 'str', 'com', 'id', 'punct', 'ws']).toContain(tok.t);
          if (l.tokens.length) expect(l.tokens[l.tokens.length - 1]!.t).not.toBe('ws');
        }
      }
    }
  });

  it('returns the same problem by its id as by its slug (D-057)', async () => {
    const byId = await get('/api/problems/1');
    const bySlug = await get('/api/problems/two-sum');
    expect(byId.statusCode).toBe(200);
    expect(byId.body).toBe(bySlug.body);
    expect(byId.headers.etag).toBe(bySlug.headers.etag);
  });

  it('returns the FR-57 404 for an id no problem has (D-057)', async () => {
    const res = await get('/api/problems/9999');
    expect(res.statusCode).toBe(404);
    expect(res.json()).toEqual(NOT_FOUND);
  });

  it('returns 404 with the exact body for an unknown slug (FR-57)', async () => {
    const res = await get('/api/problems/no-such-problem');
    expect(res.statusCode).toBe(404);
    expect(res.headers['content-type']).toBe('application/json; charset=utf-8');
    expect(res.body).toBe('{"error":"not_found","message":"Problem not found"}');
    expect(res.headers.etag).toBeUndefined();
  });

  it.each([
    ['encoded traversal', '/api/problems/..%2Fx'],
    ['81 characters', `/api/problems/${'a'.repeat(81)}`],
    ['uppercase', '/api/problems/Two-Sum'],
    ['NUL byte', '/api/problems/%00'],
    ['nested path', '/api/problems/two-sum/extra'],
    ['quote', "/api/problems/two-sum'--"],
    ['unicode', '/api/problems/tw%C3%B6-sum'],
  ])('returns the same 404 for a malformed slug (%s)', async (_name, url) => {
    const res = await get(url);
    expect(res.statusCode).toBe(404);
    expect(res.json()).toEqual(NOT_FOUND);
  });

  it('returns 404 not_found for a path-traversal slug (normalised to another /api path by the client)', async () => {
    const res = await get('/api/problems/../x');
    expect(res.statusCode).toBe(404);
    expect(res.json().error).toBe('not_found');
  });

  it('accepts an 80-character slug as well-formed (and unknown)', async () => {
    const res = await get(`/api/problems/${'a'.repeat(80)}`);
    expect(res.statusCode).toBe(404);
    expect(res.json()).toEqual(NOT_FOUND);
  });
});

describe('caching (FR-58, D-026)', () => {
  it.each(['/api/patterns', '/api/problems', '/api/problems/two-sum'])(
    '%s sends Cache-Control and a strong ETag; If-None-Match gives 304 with an empty body',
    async (url) => {
      const res = await get(url);
      expect(res.headers['cache-control']).toBe('public, max-age=300');
      const etag = res.headers.etag as string;
      expect(etag).toMatch(/^"[0-9a-f]{64}"$/);

      const again = await get(url, { 'if-none-match': etag });
      expect(again.statusCode).toBe(304);
      expect(again.body).toBe('');
      expect(again.headers.etag).toBe(etag);
      expect(again.headers['cache-control']).toBe('public, max-age=300');

      for (const inm of [`W/${etag}`, `"stale", ${etag}`, '*']) {
        expect((await get(url, { 'if-none-match': inm })).statusCode).toBe(304);
      }
      const stale = await get(url, { 'if-none-match': '"0000"' });
      expect(stale.statusCode).toBe(200);
      expect(stale.body.length).toBeGreaterThan(2);
    },
  );

  it('uses the problem content hash as the problem ETag', async () => {
    const res = await get('/api/problems/two-sum');
    const { rows } = await pool.query("SELECT content_hash FROM problems WHERE slug = 'two-sum'");
    expect(res.headers.etag).toBe(`"${rows[0].content_hash}"`);
  });

  it('changes the ETags when the content changes', async () => {
    const before = [(await get('/api/problems')).headers.etag, (await get('/api/problems/two-sum')).headers.etag];
    await pool.query("UPDATE problems SET content_hash = 'changed' WHERE slug = 'two-sum'");
    try {
      const after = [(await get('/api/problems')).headers.etag, (await get('/api/problems/two-sum')).headers.etag];
      expect(after[0]).not.toBe(before[0]);
      expect(after[1]).toBe('"changed"');
      expect((await get('/api/problems/two-sum', { 'if-none-match': before[1] as string })).statusCode).toBe(200);
    } finally {
      await resetDb();
      await seedFixtureContent();
    }
  });

  it('sends Cache-Control on 404s too, and no ETag', async () => {
    const res = await get('/api/problems/nope');
    expect(res.headers['cache-control']).toBe('public, max-age=300');
    expect(res.headers.etag).toBeUndefined();
    const route = await get('/api/nope');
    expect(route.headers['cache-control']).toBe('public, max-age=300');
  });

  it('answers HEAD with headers and no body, and honours If-None-Match', async () => {
    const res = await app.inject({ method: 'HEAD', url: '/api/problems/two-sum' });
    expect(res.statusCode).toBe(200);
    expect(res.body).toBe('');
    expect(res.headers['cache-control']).toBe('public, max-age=300');
    const etag = res.headers.etag as string;
    expect(etag).toMatch(/^"[0-9a-f]{64}"$/);
    const cond = await app.inject({ method: 'HEAD', url: '/api/problems/two-sum', headers: { 'if-none-match': etag } });
    expect(cond.statusCode).toBe(304);
  });
});

describe('consistent reads: ETag and body from one snapshot', () => {
  /** Records the SQL of every query, per pooled client, while `fn` runs; also counts queries sent via pool.query. */
  async function recordQueries(fn: () => Promise<unknown>): Promise<{ clients: string[][]; direct: number }> {
    const clients: string[][] = [];
    const connect = pool.connect.bind(pool) as () => Promise<pg.PoolClient>;
    const connectSpy = vi.spyOn(pool, 'connect').mockImplementation((async () => {
      const client = await connect();
      const log: string[] = [];
      clients.push(log);
      const query = client.query.bind(client) as (text: string, values?: unknown[]) => Promise<pg.QueryResult>;
      const restore = client.query;
      client.query = (async (text: string | { text: string }, values?: unknown[]) => {
        log.push(typeof text === 'string' ? text : text.text);
        return query(typeof text === 'string' ? text : text.text, values);
      }) as typeof client.query;
      const release = client.release.bind(client);
      client.release = ((err?: Error | boolean) => {
        client.query = restore;
        return release(err);
      }) as typeof client.release;
      return client;
    }) as unknown as typeof pool.connect);
    const directSpy = vi.spyOn(pool, 'query');
    try {
      await fn();
      return { clients, direct: directSpy.mock.calls.length };
    } finally {
      connectSpy.mockRestore();
      directSpy.mockRestore();
    }
  }

  it.each(['/api/patterns', '/api/problems', '/api/problems/two-sum'])(
    'GET %s reads the ETag and the body in one REPEATABLE READ read-only transaction',
    async (url) => {
      const { clients, direct } = await recordQueries(async () => {
        const res = await get(url);
        expect(res.statusCode).toBe(200);
        expect(res.headers.etag).toBeDefined();
      });
      expect(direct).toBe(0);
      expect(clients).toHaveLength(1);
      const log = clients[0]!;
      expect(log[0]).toBe('BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');
      expect(log[log.length - 1]).toBe('COMMIT');
      expect(log.length).toBeGreaterThanOrEqual(4);
    },
  );
});

describe('read-only methods (D-009)', () => {
  it.each([
    ['POST', '/api/patterns'],
    ['PUT', '/api/problems'],
    ['DELETE', '/api/problems/two-sum'],
    ['PATCH', '/api/problems/two-sum'],
    ['POST', '/api/problems/anything'],
  ] as const)('%s %s returns 405 with Allow', async (method, url) => {
    const res = await app.inject({
      method,
      url,
      headers: { 'content-type': 'application/json' },
      payload: '{"x":1}',
    });
    expect(res.statusCode).toBe(405);
    expect(res.headers.allow).toBe('GET, HEAD');
    expect(res.json()).toEqual({ error: 'method_not_allowed', message: 'Method not allowed' });
  });

  it('unknown /api route returns 404 in the spec shape', async () => {
    const res = await get('/api/problemz');
    expect(res.statusCode).toBe(404);
    expect(res.json()).toEqual({ error: 'not_found', message: 'Route not found' });
  });
});

describe('before seeding (D-010)', () => {
  it('answers 503 starting with no-store when the database has no content', async () => {
    await resetDb();
    try {
      for (const url of ['/api/patterns', '/api/problems', '/api/problems/two-sum']) {
        const res = await get(url);
        expect(res.statusCode).toBe(503);
        expect(res.headers['cache-control']).toBe('no-store');
        expect(res.json()).toEqual({ error: 'starting', message: 'Content is still loading' });
      }
    } finally {
      await seedFixtureContent();
    }
  });
});

describe('GET /health after seeding (FR-56)', () => {
  it('returns exactly {"status":"ok"} with no cache headers', async () => {
    const res = await get('/health');
    expect(res.statusCode).toBe(200);
    expect(res.body).toBe('{"status":"ok"}');
    expect(res.headers['cache-control']).toBeUndefined();
  });
});
