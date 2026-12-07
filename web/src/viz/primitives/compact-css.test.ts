// @vitest-environment node
/** VS-51 (D-034): array/grid/string values are 17px mono on desktop and 15px below 640px (spec over prototype). */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { COMPACT_QUERY } from './motion';

const css = readFileSync(path.resolve(__dirname, 'viz.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

/** Bodies of every `@media <query> { ... }` block (one nesting level). */
function mediaBlocks(query: string): string[] {
  const out: string[] = [];
  const re = /@media\s*([^{]+)\{((?:[^{}]*\{[^{}]*\})*[^{}]*)\}/g;
  for (const m of css.matchAll(re)) if (m[1]!.trim() === query) out.push(m[2]!);
  return out;
}

describe('VS-51: cell values 17px on desktop, 15px on phones', () => {
  it('cells default to 17px mono', () => {
    expect(css).toMatch(/\n\.viz-cell \{[^}]*font: 500 17px\/1 var\(--viz-mono\);/);
  });

  it('cells use 15px below 640px (the compact breakpoint)', () => {
    const blocks = mediaBlocks(COMPACT_QUERY);
    expect(blocks.length).toBeGreaterThan(0);
    expect(blocks.some((b) => /(^|\})\s*\.viz-cell\s*\{\s*font-size:\s*15px;\s*\}/.test(b))).toBe(true);
  });
});
