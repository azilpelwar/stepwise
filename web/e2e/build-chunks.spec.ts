import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import { PROBLEMS } from './problems';

/**
 * NFR-1 (D-029): each problem's tracers, explainer and inputs are their own lazy chunk, and the panel views, the
 * player and the problem screen stay out of the entry chunk the catalogue loads. Checked on a real production
 * build (Vite manifest) in a temporary directory.
 */

type Chunk = { file: string; isEntry?: boolean; isDynamicEntry?: boolean; imports?: string[]; src?: string };

const webDir = fileURLToPath(new URL('..', import.meta.url));

test('every problem is its own lazy chunk; panels and the problem screen are split from the entry', () => {
  test.setTimeout(120_000);
  const out = mkdtempSync(join(tmpdir(), 'stepwise-build-'));
  try {
    execFileSync('npx', ['vite', 'build', '--manifest', '--outDir', out, '--emptyOutDir', '--logLevel', 'error'], {
      cwd: webDir,
      stdio: 'pipe',
    });
    const manifest = JSON.parse(readFileSync(join(out, '.vite/manifest.json'), 'utf8')) as Record<string, Chunk>;
    const [entryKey, entry] = Object.entries(manifest).find(([, c]) => c.isEntry)!;
    // Everything the entry loads up front: itself and its static imports, recursively.
    const eager = new Set<string>();
    const walk = (key: string) => {
      if (eager.has(key)) return;
      eager.add(key);
      for (const k of manifest[key]?.imports ?? []) walk(k);
    };
    walk(entryKey);

    const files = new Set<string>();
    for (const p of PROBLEMS) {
      const key = `src/viz/problems/${p.slug}/index.ts`;
      const chunk = manifest[key];
      expect(chunk, `${key} in the manifest`).toBeDefined();
      expect(chunk!.isDynamicEntry, `${p.slug} is loaded lazily`).toBe(true);
      expect(eager.has(key), `${p.slug} is not in the entry`).toBe(false);
      files.add(chunk!.file);
    }
    expect(files.size, 'one chunk per problem').toBe(PROBLEMS.length);

    for (const key of ['src/pages/ProblemView.tsx', 'src/pages/About.tsx']) {
      expect(manifest[key]?.isDynamicEntry, `${key} is loaded lazily`).toBe(true);
      expect(eager.has(key)).toBe(false);
    }
    // The panel views (StringView, TreeView, …) live in chunks only the lazy pages import.
    const panelChunks = Object.entries(manifest).filter(([, c]) => /panelViews/.test(c.file));
    expect(panelChunks.length, 'a panelViews chunk').toBeGreaterThan(0);
    for (const [k] of panelChunks) expect(eager.has(k), `${k} is not in the entry`).toBe(false);
    const entryBytes = statSync(join(out, entry.file)).size;
    // Guard against a regression that pulls the visualization back in (was 711 kB before the split).
    expect(entryBytes).toBeLessThan(550_000);
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});
