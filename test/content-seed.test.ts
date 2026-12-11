import { execFile } from 'node:child_process';
import { cp, readFile, rm, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { ContentError, loadContent } from '../src/content/load.js';
import { seedContent } from '../src/content/seed.js';
import { pool } from '../src/db/pool.js';
import {
  copyContent,
  CONTENT_DIR,
  editJson,
  FIXTURE_PROBLEMS,
  loadFixtureContent,
  seedFixtureContent,
  type LooseJson,
} from './helpers/content.js';
import { resetDb } from './helpers/db.js';
import { testDatabaseUrl } from './helpers/test-db-url.js';

const META = 'problems/two-sum/meta.json';
const cleanups: Array<() => Promise<void>> = [];
afterEach(async () => {
  while (cleanups.length) await cleanups.pop()!();
});

async function tmpContent(): Promise<string> {
  const { dir, cleanup } = await copyContent();
  cleanups.push(cleanup);
  return dir;
}

/** A throwaway copy of the seeder fixture (Two Sum only), so exact row counts hold as problems are added. */
async function tmpFixture(): Promise<string> {
  const { dir, cleanup } = await copyContent(FIXTURE_PROBLEMS);
  cleanups.push(cleanup);
  return dir;
}

/** Loads `dir` and returns the ContentError lines, failing the test if loading succeeds. */
async function issuesOf(dir: string): Promise<string[]> {
  try {
    await loadContent(dir);
  } catch (err) {
    if (err instanceof ContentError) return err.issues;
    throw err;
  }
  throw new Error('expected loadContent to fail');
}

async function expectIssue(edit: (dir: string) => Promise<void>, expected: string): Promise<void> {
  const dir = await tmpContent();
  await edit(dir);
  expect(await issuesOf(dir)).toContain(expected);
}

const editMeta = (fn: Parameters<typeof editJson>[2]) => (dir: string) => editJson(dir, META, fn);

describe('content validator', () => {
  describe('problem ids (D-057)', () => {
    it('gives every real problem a unique id that the ledger records', async () => {
      const bundle = await loadContent(CONTENT_DIR);
      const ledger = JSON.parse(await readFile(path.join(CONTENT_DIR, 'problem-ids.json'), 'utf8')) as {
        problems: Array<{ id: number; slug: string }>;
      };
      const ids = bundle.problems.map((p) => p.id);
      expect(new Set(ids).size).toBe(ids.length);
      for (const p of bundle.problems) expect(ledger.problems).toContainEqual({ id: p.id, slug: p.slug });
    });

    it('rejects a changed id', async () => {
      await expectIssue(
        editMeta((m) => (m.id = 42)),
        'content/problems/two-sum/meta.json: id: must stay 1 (ids never change, D-057)',
      );
    });

    it("rejects a new problem that reuses another problem's id, even a deleted one's", async () => {
      const dir = await tmpContent();
      await rm(path.join(dir, 'problems/top-k-frequent-elements'), { recursive: true });
      await cp(path.join(dir, 'problems/two-sum'), path.join(dir, 'problems/two-sum-copy'), { recursive: true });
      await editJson(dir, 'problems/two-sum-copy/meta.json', (m) => {
        m.id = 2;
        m.lcNumber = 9999;
        m.sortOrder = 3;
      });
      await editJson(dir, 'problem-ids.json', (l) => l.problems.push({ id: 2, slug: 'two-sum-copy' }));
      const issues = await issuesOf(dir);
      expect(issues).toContain('content/problem-ids.json: problems: id 2 is listed twice');
      expect(issues).toContain(
        'content/problems/two-sum-copy/meta.json: id: 2 belongs to top-k-frequent-elements (ids are never reused)',
      );
    });

    it('rejects a new id that is not in the ledger', async () => {
      const dir = await tmpContent();
      await cp(path.join(dir, 'problems/two-sum'), path.join(dir, 'problems/two-sum-copy'), { recursive: true });
      await editJson(dir, 'problems/two-sum-copy/meta.json', (m) => {
        m.id = 14;
        m.lcNumber = 9999;
        m.sortOrder = 3;
      });
      expect(await issuesOf(dir)).toContain(
        'content/problems/two-sum-copy/meta.json: id: 14 is not in content/problem-ids.json (add { "id": 14, "slug": "two-sum-copy" })',
      );
    });

    it('rejects two problems with the same id', async () => {
      const dir = await tmpContent();
      await cp(path.join(dir, 'problems/two-sum'), path.join(dir, 'problems/two-sum-copy'), { recursive: true });
      await editJson(dir, 'problems/two-sum-copy/meta.json', (m) => {
        m.lcNumber = 9999;
        m.sortOrder = 3;
      });
      expect(await issuesOf(dir)).toContain('content/problems/two-sum-copy/meta.json: id: already used by two-sum');
    });

    it('rejects an all-digit problem slug (it would read as an id)', async () => {
      const dir = await tmpContent();
      await cp(path.join(dir, 'problems/two-sum'), path.join(dir, 'problems/123'), { recursive: true });
      expect(await issuesOf(dir)).toContain(
        'content/problems/123: (directory): problem directory name must contain a letter',
      );
    });
  });

  it('accepts the real content/ tree', async () => {
    const bundle = await loadContent(CONTENT_DIR);
    expect(bundle.patterns).toHaveLength(8);
    expect(bundle.problems.map((p) => p.slug)).toContain('two-sum');
    expect(bundle.contentHash).toMatch(/^[0-9a-f]{64}$/);
  });

  it('is deterministic: the same files give the same hashes', async () => {
    const a = await loadContent(CONTENT_DIR);
    const b = await loadContent(CONTENT_DIR);
    expect(b.contentHash).toBe(a.contentHash);
    expect(b.problems[0]!.contentHash).toBe(a.problems[0]!.contentHash);
  });

  it('rejects a summary over 600 characters', async () => {
    await expectIssue(
      (dir) => writeFile(path.join(dir, 'problems/two-sum/summary.md'), 'x'.repeat(601)),
      'content/problems/two-sum/summary.md: summary: must be at most 600 characters (has 601)',
    );
  });

  it('accepts a summary of exactly 600 characters', async () => {
    const dir = await tmpContent();
    await writeFile(path.join(dir, 'problems/two-sum/summary.md'), 'é'.repeat(600));
    await expect(loadContent(dir)).resolves.toBeDefined();
  });

  it('rejects two default approaches', async () => {
    await expectIssue(
      editMeta((m) => (m.approaches[0].isDefault = true)),
      'content/problems/two-sum/meta.json: approaches: exactly one approach must be the default',
    );
  });

  it('rejects zero default approaches', async () => {
    await expectIssue(
      editMeta((m) => (m.approaches[1].isDefault = false)),
      'content/problems/two-sum/meta.json: approaches: exactly one approach must be the default',
    );
  });

  it('rejects 2 examples', async () => {
    await expectIssue(
      editMeta((m) => m.examples.pop()),
      'content/problems/two-sum/meta.json: examples: must have exactly 3 examples',
    );
  });

  it('rejects 4 approaches', async () => {
    await expectIssue(
      editMeta((m) => m.approaches.push({ ...m.approaches[0], key: 'b' }, { ...m.approaches[0], key: 'c' })),
      'content/problems/two-sum/meta.json: approaches: must have 1-3 approaches',
    );
  });

  it('rejects a missing language file', async () => {
    await expectIssue(
      (dir) => unlink(path.join(dir, 'problems/two-sum/hash-map.ts')),
      'content/problems/two-sum/hash-map.ts: (file): file is missing (approach "hash-map" needs typescript code)',
    );
  });

  it('rejects a code file for an approach that does not exist', async () => {
    await expectIssue(
      (dir) => cp(path.join(dir, 'problems/two-sum/hash-map.py'), path.join(dir, 'problems/two-sum/sorting.py')),
      'content/problems/two-sum/sorting.py: (file): unexpected file (no approach with this key)',
    );
  });

  it('rejects a bad approach key', async () => {
    await expectIssue(
      editMeta((m) => (m.approaches[0].key = 'Brute_Force')),
      'content/problems/two-sum/meta.json: approaches.0.key: must match ^[a-z0-9-]+$',
    );
  });

  it.each([
    ['hint', (m: LooseJson): unknown => (m.hint = 'h'.repeat(161)), 'hint: must be at most 160 characters'],
    ['watchOut', (m: LooseJson): unknown => (m.watchOut = 'w'.repeat(141)), 'watchOut: must be at most 140 characters'],
    [
      'insight',
      (m: LooseJson): unknown => (m.approaches[1].insight = 'i'.repeat(221)),
      'approaches.1.insight: must be at most 220 characters',
    ],
    [
      'scenario title',
      (m: LooseJson): unknown => (m.examples[0].scenario.title = 't'.repeat(41)),
      'examples.0.scenario.title: must be at most 40 characters',
    ],
    [
      'scenario story',
      (m: LooseJson): unknown => (m.examples[1].scenario.story = 's'.repeat(141)),
      'examples.1.scenario.story: must be at most 140 characters',
    ],
    [
      'scenario name',
      (m: LooseJson): unknown => (m.examples[0].scenario.names.nums[1] = 'A very long name'),
      'examples.0.scenario.names.nums.1: must be at most 12 characters',
    ],
    [
      'narration',
      (m: LooseJson): unknown => (m.examples[2].scenario.narration.goal = 'g'.repeat(141)),
      'examples.2.scenario.narration.goal: must be at most 140 characters',
    ],
    [
      'mapping too short',
      (m: LooseJson): unknown => (m.examples[0].scenario.mapping = [['nums', 'prices']]),
      'examples.0.scenario.mapping: must have 2-4 rows',
    ],
    [
      'mapping too long',
      (m: LooseJson): unknown => m.examples[0].scenario.mapping.push(['nums', 'a'], ['nums', 'b']),
      'examples.0.scenario.mapping: must have 2-4 rows',
    ],
    [
      'difficulty',
      (m: LooseJson): unknown => (m.difficulty = 'Easy'),
      'difficulty: Invalid option: expected one of "easy"|"medium"|"hard"',
    ],
  ] as const)('rejects an invalid %s with file and field', async (_name, edit, issue) => {
    await expectIssue(editMeta(edit), `content/problems/two-sum/meta.json: ${issue}`);
  });

  it('rejects an io input type that is not a §7.5 editor type', async () => {
    const dir = await tmpContent();
    await editMeta((m) => (m.io.inputs[0].type = 'array'))(dir);
    const issues = await issuesOf(dir);
    expect(
      issues.some((i) => i.startsWith('content/problems/two-sum/meta.json: io.inputs.0.type: Invalid option')),
    ).toBe(true);
  });

  it('rejects an io output type outside the known output types, and accepts bool', async () => {
    const dir = await tmpContent();
    await editMeta((m) => (m.io.output.type = 'boolean'))(dir);
    const issues = await issuesOf(dir);
    expect(issues.some((i) => i.startsWith('content/problems/two-sum/meta.json: io.output.type: Invalid option'))).toBe(
      true,
    );
    const ok = await tmpContent();
    await editMeta((m) => (m.io.output.type = 'bool'))(ok);
    await expect(loadContent(ok)).resolves.toBeDefined();
  });

  it('rejects object-form scenario names keyed by a value that is not in the input', async () => {
    await expectIssue(
      editMeta((m) => (m.examples[0].scenario.names.nums = { '3': 'Pens', '42': 'Nothing' })),
      'content/problems/two-sum/meta.json: examples.0.scenario.names.nums.42: "42" is not a value in input "nums"',
    );
  });

  it('accepts object-form scenario names keyed by values present in the input', async () => {
    const dir = await tmpContent();
    await editMeta((m) => (m.examples[0].scenario.names.nums = { '3': 'Pens', '11': 'Mug' }))(dir);
    await expect(loadContent(dir)).resolves.toBeDefined();
  });

  it('does not count an init step inside a helpers region (EN-14)', async () => {
    await expectIssue(async (dir) => {
      const f = path.join(dir, 'problems/two-sum/brute-force.py');
      const src = (await readFile(f, 'utf8')).replace('  #@ init', '');
      await writeFile(f, `#region helpers\ndef unused():  #@ init\n    pass\n#endregion\n${src}`);
    }, 'content/problems/two-sum/brute-force.py: steps: step "init" is missing (EN-14)');
  });

  it('rejects scenario names whose count differs from the element count', async () => {
    await expectIssue(
      editMeta((m) => m.examples[0].scenario.names.nums.pop()),
      'content/problems/two-sum/meta.json: examples.0.scenario.names.nums: must have one name per element (4), has 3',
    );
  });

  it('rejects an icon that is not in icons.json', async () => {
    await expectIssue(
      editMeta((m) => (m.examples[1].scenario.icon = 'rocket')),
      'content/problems/two-sum/meta.json: examples.1.scenario.icon: unknown icon "rocket" (not in content/icons.json)',
    );
  });

  it('rejects a mapping row that names neither an input nor "answer"', async () => {
    await expectIssue(
      editMeta((m) => (m.examples[0].scenario.mapping[0][0] = 'prices')),
      'content/problems/two-sum/meta.json: examples.0.scenario.mapping.0.0: must be an input name or "answer"',
    );
  });

  it('rejects an example whose input keys differ from io.inputs', async () => {
    await expectIssue(
      editMeta((m) => (m.examples[1].input = { nums: [1, 2] })),
      'content/problems/two-sum/meta.json: examples.1.input: keys must be exactly the io inputs (nums, target)',
    );
  });

  it('rejects a wrong example label', async () => {
    await expectIssue(
      editMeta((m) => (m.examples[1].label = 'Example 3')),
      'content/problems/two-sum/meta.json: examples.1.label: must be "Example 2"',
    );
  });

  it('rejects an unknown pattern', async () => {
    await expectIssue(
      editMeta((m) => (m.pattern = 'sorting')),
      'content/problems/two-sum/meta.json: pattern: unknown pattern "sorting" (not in content/patterns.json)',
    );
  });

  it('rejects unknown fields (strict)', async () => {
    await expectIssue(
      editMeta((m) => (m.extra = 1)),
      'content/problems/two-sum/meta.json: (root): Unrecognized key: "extra"',
    );
  });

  it('rejects tests.json with fewer than 8 cases', async () => {
    await expectIssue(
      (dir) => editJson(dir, 'problems/two-sum/tests.json', (t) => (t.cases = t.cases.slice(0, 7))),
      'content/problems/two-sum/tests.json: cases: must have at least 8 cases (the 3 examples + 5 edge cases)',
    );
  });

  it('rejects tests.json that does not include every example', async () => {
    await expectIssue(
      (dir) => editJson(dir, 'problems/two-sum/tests.json', (t) => (t.cases[0].expected = [3, 1, 0])),
      'content/problems/two-sum/tests.json: cases: must include example 1 (same input and expected)',
    );
  });

  it('rejects code whose step keys differ between languages', async () => {
    await expectIssue(async (dir) => {
      const f = path.join(dir, 'problems/two-sum/hash-map.js');
      await writeFile(f, (await readFile(f, 'utf8')).replace('//@ insert', '//@ store'));
    }, 'content/problems/two-sum/hash-map.*: steps: step keys differ between languages (python: init loop compute-need lookup return insert; javascript: init loop compute-need lookup return store; typescript: init loop compute-need lookup return insert)');
  });

  it('rejects code without an init step', async () => {
    await expectIssue(async (dir) => {
      const f = path.join(dir, 'problems/two-sum/brute-force.py');
      await writeFile(f, (await readFile(f, 'utf8')).replace('  #@ init', ''));
    }, 'content/problems/two-sum/brute-force.py: steps: step "init" is missing (EN-14)');
  });

  it('rejects code that does not declare the tests.json function in LeetCode style', async () => {
    await expectIssue(async (dir) => {
      const f = path.join(dir, 'problems/two-sum/hash-map.js');
      await writeFile(f, (await readFile(f, 'utf8')).replace('var twoSum = function', 'const twoSum = function'));
    }, 'content/problems/two-sum/hash-map.js: signature: must declare twoSum in LeetCode style (EN-16)');
  });

  it('rejects a malformed step key, naming the line', async () => {
    await expectIssue(async (dir) => {
      const f = path.join(dir, 'problems/two-sum/hash-map.py');
      await writeFile(f, (await readFile(f, 'utf8')).replace('#@ lookup', '#@ Look_Up'));
    }, 'content/problems/two-sum/hash-map.py: line 6: invalid step key "Look_Up" (must match ^[a-z0-9-]+$)');
  });

  it('rejects invalid JSON', async () => {
    const dir = await tmpContent();
    await writeFile(path.join(dir, 'patterns.json'), '{ nope');
    const issues = await issuesOf(dir);
    expect(issues.some((i) => i.startsWith('content/patterns.json: (root): invalid JSON'))).toBe(true);
  });

  it('rejects duplicate pattern sort orders', async () => {
    await expectIssue(
      (dir) => editJson(dir, 'patterns.json', (p) => (p.patterns[1].sortOrder = 1)),
      'content/patterns.json: patterns: sortOrder values must be unique',
    );
  });

  it('rejects two problems with the same LeetCode number', async () => {
    const dir = await tmpContent();
    await cp(path.join(dir, 'problems/two-sum'), path.join(dir, 'problems/two-sum-copy'), { recursive: true });
    await editJson(dir, 'problems/two-sum-copy/meta.json', (m) => (m.sortOrder = 2));
    expect(await issuesOf(dir)).toContain('content/problems/two-sum-copy/meta.json: lcNumber: already used by two-sum');
  });

  it('reports every problem at once, one "<file>: <field>: <reason>" per line', async () => {
    const dir = await tmpContent();
    await editMeta((m) => {
      m.hint = 'h'.repeat(161);
      m.examples[0].scenario.title = 't'.repeat(41);
    })(dir);
    const issues = await issuesOf(dir);
    expect(issues.length).toBeGreaterThanOrEqual(2);
    for (const i of issues) expect(i).toMatch(/^content\/\S+: \S.*: .+$/);
  });
});

describe('server startup with invalid content', () => {
  it('exits non-zero and names the file and field', async () => {
    const dir = await tmpContent();
    await writeFile(path.join(dir, 'problems/two-sum/summary.md'), 'x'.repeat(700));
    const run = promisify(execFile);
    const err = await run(process.execPath, ['--import', 'tsx', 'src/server.ts'], {
      env: { ...process.env, CONTENT_DIR: dir, DATABASE_URL: testDatabaseUrl, PORT: '39999', LOG_LEVEL: 'silent' },
      timeout: 20_000,
    }).then(
      () => null,
      (e: { code: number; stderr: string }) => e,
    );
    expect(err).not.toBeNull();
    expect(err!.code).toBe(1);
    expect(err!.stderr).toContain('content/problems/two-sum/summary.md: summary: must be at most 600 characters');
  }, 30_000);
});

describe('seeder (CT-5)', () => {
  beforeAll(async () => {
    await resetDb();
  });

  const count = async (table: string) =>
    (await pool.query<{ n: number }>(`SELECT count(*)::int AS n FROM ${table}`)).rows[0]!.n;

  it('seeds an empty database, then skips when the content hash is unchanged', async () => {
    await resetDb();
    const first = await seedFixtureContent();
    expect(first.result.status).toBe('seeded');
    expect(await count('problems')).toBe(1);
    expect(await count('approaches')).toBe(2);
    expect(await count('snippets')).toBe(6);
    expect(await count('examples')).toBe(3);
    expect(await count('patterns')).toBe(8);
    const state = await pool.query('SELECT content_hash, seeded_at FROM content_state');
    expect(state.rows[0].content_hash).toBe(first.bundle.contentHash);

    const second = await seedFixtureContent();
    expect(second.result).toEqual({ status: 'skipped', contentHash: first.bundle.contentHash });
    const after = await pool.query('SELECT content_hash, seeded_at FROM content_state');
    expect(after.rows[0].seeded_at).toEqual(state.rows[0].seeded_at);
  });

  it('re-seeds a changed problem when the content hash changes', async () => {
    await resetDb();
    await seedFixtureContent();
    const dir = await tmpFixture();
    await editMeta((m) => (m.hint = 'A changed hint.'))(dir);
    const bundle = await loadContent(dir);
    const res = await seedContent(pool, bundle);
    expect(res).toMatchObject({ status: 'seeded', upserted: ['two-sum'], deleted: [] });
    const row = await pool.query("SELECT hint, content_hash FROM problems WHERE slug = 'two-sum'");
    expect(row.rows[0].hint).toBe('A changed hint.');
    expect(row.rows[0].content_hash).toBe(bundle.problems[0]!.contentHash);
    expect(await count('approaches')).toBe(2);
    expect(await count('snippets')).toBe(6);
  });

  it('deletes problems removed from content/ (with their children) and unused patterns', async () => {
    await resetDb();
    const dir = await tmpFixture();
    await cp(path.join(dir, 'problems/two-sum'), path.join(dir, 'problems/two-sum-copy'), { recursive: true });
    await editJson(dir, 'problems/two-sum-copy/meta.json', (m) => {
      m.id = 9999;
      m.lcNumber = 9999;
      m.sortOrder = 2;
    });
    await editJson(dir, 'problem-ids.json', (l) => l.problems.push({ id: 9999, slug: 'two-sum-copy' }));
    expect((await seedContent(pool, await loadContent(dir))).status).toBe('seeded');
    expect(await count('problems')).toBe(2);
    expect(await count('snippets')).toBe(12);

    await rm(path.join(dir, 'problems/two-sum-copy'), { recursive: true });
    await editJson(
      dir,
      'patterns.json',
      (p) => (p.patterns = p.patterns.filter((x: { slug: string }) => x.slug !== 'graphs')),
    );
    const res = await seedContent(pool, await loadContent(dir));
    expect(res).toMatchObject({ status: 'seeded', upserted: [], deleted: ['two-sum-copy'] });
    expect(await count('problems')).toBe(1);
    expect(await count('approaches')).toBe(2);
    expect(await count('snippets')).toBe(6);
    expect(await count('examples')).toBe(3);
    expect(await count('patterns')).toBe(7);
  });

  it('two concurrent seeders of the same content: one seeds, one skips, one consistent state', async () => {
    await resetDb();
    const bundle = await loadFixtureContent();
    const results = await Promise.all([seedContent(pool, bundle), seedContent(pool, bundle)]);
    expect(results.map((r) => r.status).sort()).toEqual(['seeded', 'skipped']);
    expect(await count('problems')).toBe(1);
    expect(await count('approaches')).toBe(2);
    expect(await count('snippets')).toBe(6);
    expect(await count('examples')).toBe(3);
    expect(await count('content_state')).toBe(1);
  });

  it('two concurrent seeders of different content end in exactly one of the two states', async () => {
    await resetDb();
    const a = await loadFixtureContent();
    const dir = await tmpFixture();
    await editMeta((m) => (m.hint = 'Other hint.'))(dir);
    const b = await loadContent(dir);
    const results = await Promise.all([seedContent(pool, a), seedContent(pool, b)]);
    expect(results.every((r) => r.status === 'seeded')).toBe(true);
    const state = (await pool.query('SELECT content_hash FROM content_state')).rows[0].content_hash as string;
    const winner = state === a.contentHash ? a : b;
    expect([a.contentHash, b.contentHash]).toContain(state);
    const row = await pool.query("SELECT hint, content_hash FROM problems WHERE slug = 'two-sum'");
    expect(row.rows[0].content_hash).toBe(winner.problems[0]!.contentHash);
    expect(row.rows[0].hint).toBe(winner.problems[0]!.hint);
    expect(await count('approaches')).toBe(2);
    expect(await count('snippets')).toBe(6);
  });

  it('rolls back everything when a write fails mid-transaction', async () => {
    await resetDb();
    await seedFixtureContent();
    const bundle = await loadFixtureContent();
    const broken = structuredClone(bundle);
    broken.contentHash = 'x'.repeat(64);
    broken.problems[0]!.contentHash = 'y'.repeat(64);
    broken.problems[0]!.hint = 'Changed.';
    broken.problems[0]!.summary = 's'.repeat(601); // violates the DB CHECK
    await expect(seedContent(pool, broken)).rejects.toThrow();
    const row = await pool.query("SELECT hint FROM problems WHERE slug = 'two-sum'");
    expect(row.rows[0].hint).toBe(bundle.problems[0]!.hint);
    const state = await pool.query('SELECT content_hash FROM content_state');
    expect(state.rows[0].content_hash).toBe(bundle.contentHash);
  });
});
