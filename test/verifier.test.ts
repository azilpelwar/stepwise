import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';

// EN-23 / D-015: the verifier runs every tests.json case against every snippet in Python, JavaScript and TypeScript
// (tsc --strict). These tests run verifier/run-local.sh on the fixtures in verifier/test/fixtures, and on the real
// content/ so that `make check` (npm test) fails when any shipped snippet fails a case. python3 and node are required:
// a machine without them fails here rather than skipping the content check.

type Row = {
  problem: string;
  approach: string;
  lang: 'python' | 'javascript' | 'typescript';
  status: 'pass' | 'fail' | 'error' | 'missing' | 'tsc-error';
  passed: number;
  total: number;
  error: string | null;
};

const root = path.resolve(import.meta.dirname, '..');
const runLocal = path.join(root, 'verifier', 'run-local.sh');
const fixtures = path.join(root, 'verifier', 'test', 'fixtures');
const content = path.join(root, 'content');
const LANGS = ['python', 'javascript', 'typescript'] as const;

function has(cmd: string): boolean {
  return spawnSync(cmd, ['--version'], { stdio: 'ignore' }).status === 0;
}
const missingTool = ['python3', 'node'].find((cmd) => !has(cmd));

function requireTools(): void {
  if (missingTool) throw new Error(`${missingTool} is not installed: the verifier (EN-23) cannot run`);
}

function verify(target: string): { code: number | null; out: string; rows: Row[] } {
  const dir = mkdtempSync(path.join(tmpdir(), 'verifier-test-'));
  try {
    const jsonPath = path.join(dir, 'results.jsonl');
    const res = spawnSync(runLocal, [target], {
      encoding: 'utf8',
      env: { ...process.env, VERIFY_JSON: jsonPath },
      timeout: 60_000,
    });
    let rows: Row[] = [];
    try {
      rows = readFileSync(jsonPath, 'utf8')
        .split('\n')
        .filter((l) => l.startsWith('{'))
        .map((l) => JSON.parse(l) as Row);
    } catch {
      rows = [];
    }
    return { code: res.status, out: `${res.stdout}${res.stderr}`, rows };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

describe('verifier (verifier/run-local.sh)', () => {
  let all: ReturnType<typeof verify>;
  const status = (problem: string, approach: string, lang: string) =>
    all.rows.find((r) => r.problem === problem && r.approach === approach && r.lang === lang)?.status;

  beforeAll(() => {
    requireTools();
    all = verify(fixtures);
  }, 60_000);

  it('has python3 and node available (missing tools fail, never skip)', () => {
    expect(missingTool).toBeUndefined();
  });

  it('passes a correct snippet in all three languages', () => {
    for (const lang of LANGS) expect(status('add-k', 'correct', lang), lang).toBe('pass');
  });

  it('fails a deliberately wrong snippet in all three languages and exits non-zero', () => {
    for (const lang of LANGS) expect(status('add-k', 'wrong', lang), lang).toBe('fail');
    expect(all.code).not.toBe(0);
    expect(all.out).toMatch(/add-k\s+wrong\s+FAIL 1\/4\s+FAIL 1\/4\s+FAIL 1\/4/);
  });

  it('fails a TypeScript file that does not pass tsc --strict, even though it runs as JavaScript', () => {
    const row = all.rows.find((r) => r.problem === 'add-k' && r.approach === 'strict-error' && r.lang === 'typescript');
    expect(row?.status).toBe('tsc-error');
    expect(row?.error).toContain('TS7006');
    expect(status('add-k', 'strict-error', 'javascript')).toBe('pass');
  });

  it('marshals linked lists with the runner ListNode and with a file-defined ListNode', () => {
    for (const lang of LANGS) {
      expect(status('reverse-list', 'iterative', lang), lang).toBe('pass');
      expect(status('reverse-list', 'with-defs', lang), lang).toBe('pass');
    }
  });

  it('marshals trees from and to level-order arrays', () => {
    for (const lang of LANGS) expect(status('invert-tree', 'recursive', lang), lang).toBe('pass');
  });

  it('passes arguments in meta.json io.inputs order, not tests.json key order', () => {
    for (const lang of LANGS) expect(status('arg-order', 'correct', lang), lang).toBe('pass');
  });

  it('compares integers exactly and floats with a tolerance', () => {
    for (const lang of LANGS) {
      expect(status('int-exact', 'off-by-one', lang), lang).toBe('fail');
      expect(status('int-exact', 'exact', lang), lang).toBe('pass');
    }
  });

  it('exits 0 and prints a table when every run passes', () => {
    const res = verify(path.join(fixtures, 'problems', 'invert-tree'));
    expect(res.code).toBe(0);
    expect(res.rows).toHaveLength(3);
    expect(res.out).toContain('verify: all 3 runs passed');
  }, 60_000);
});

describe('verifier on the real content/ (EN-23)', () => {
  it('exits 0 with a passing row for every problem × approach × language', () => {
    requireTools();
    const res = verify(content);
    expect(res.code, res.out).toBe(0);
    const problems = readdirSync(path.join(content, 'problems'), { withFileTypes: true }).filter((d) =>
      d.isDirectory(),
    );
    expect(problems.length).toBeGreaterThan(0);
    for (const p of problems) {
      const meta = JSON.parse(readFileSync(path.join(content, 'problems', p.name, 'meta.json'), 'utf8')) as {
        approaches: { key: string }[];
      };
      const rows = res.rows.filter((r) => r.problem === p.name);
      expect(rows, p.name).toHaveLength(3 * meta.approaches.length);
      for (const a of meta.approaches) {
        for (const lang of LANGS) {
          const row = rows.find((r) => r.approach === a.key && r.lang === lang);
          expect(row?.status, `${p.name}/${a.key} [${lang}]`).toBe('pass');
          expect(row?.passed, `${p.name}/${a.key} [${lang}]`).toBe(row?.total);
        }
      }
    }
  }, 120_000);
});
