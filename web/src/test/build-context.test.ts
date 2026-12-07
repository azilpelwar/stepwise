import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/**
 * Red-team finding RT-5: `docker compose up --build` failed because `npm run build` typechecked a test that imports
 * ../content/icons.json, outside the web/ build context. The production build must only need files inside web/.
 */
const webDir = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const srcDir = join(webDir, 'src');
const isTest = (f: string) => /\.test\.tsx?$/.test(f) || relative(srcDir, f).startsWith('test');

function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? files(join(dir, e.name)) : /\.(ts|tsx)$/.test(e.name) ? [join(dir, e.name)] : [],
  );
}

describe('production build context (web/ only)', () => {
  it('npm run build typechecks tsconfig.app.json, which leaves tests out', () => {
    const pkg = JSON.parse(readFileSync(join(webDir, 'package.json'), 'utf8')) as { scripts: Record<string, string> };
    expect(pkg.scripts.build).toBe('tsc -p tsconfig.app.json && vite build');
    const app = readFileSync(join(webDir, 'tsconfig.app.json'), 'utf8');
    expect(app).toContain('"src/**/*.test.tsx"');
    expect(app).toContain('"src/test"');
  });

  it('typecheck still covers the tests (tsconfig.test.json is referenced)', () => {
    expect(readFileSync(join(webDir, 'tsconfig.json'), 'utf8')).toContain('./tsconfig.test.json');
  });

  it('no non-test source file imports anything outside web/', () => {
    const outside: string[] = [];
    for (const f of files(srcDir).filter((x) => !isTest(x))) {
      for (const m of readFileSync(f, 'utf8').matchAll(/from\s+['"](\.{1,2}\/[^'"]+)['"]/g)) {
        const target = resolve(dirname(f), m[1] ?? '');
        if (relative(webDir, target).startsWith('..')) outside.push(`${relative(webDir, f)} → ${m[1]}`);
      }
    }
    expect(outside).toEqual([]);
  });
});
