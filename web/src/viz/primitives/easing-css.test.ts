// @vitest-environment node
/**
 * VS-30: every transition and keyframe animation of the visualization uses the one easing,
 * cubic-bezier(0.2, 0, 0, 1) (`--viz-ease`), and none loops, bounces or alternates.
 */
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { EASING } from '../engine/timing';

const VIZ = path.resolve(__dirname, '..');
function cssFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((d) =>
    d.isDirectory() ? cssFiles(path.join(dir, d.name)) : d.name.endsWith('.css') ? [path.join(dir, d.name)] : [],
  );
}
/** Splits a comma list at top level (not inside calc(...) or var(...)). */
function topLevelParts(value: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let cur = '';
  for (const ch of value) {
    if (ch === '(') depth++;
    if (ch === ')') depth--;
    if (ch === ',' && depth === 0) {
      parts.push(cur.trim());
      cur = '';
    } else cur += ch;
  }
  parts.push(cur.trim());
  return parts.filter(Boolean);
}

describe('VS-30: one easing everywhere in the visualization CSS', () => {
  const files = cssFiles(VIZ);
  const read = (f: string) => readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

  it('defines --viz-ease as the engine easing', () => {
    const viz = read(path.join(VIZ, 'primitives', 'viz.css'));
    expect(viz).toContain(`--viz-ease: ${EASING};`);
  });

  it('gives every transition and animation part var(--viz-ease)', () => {
    const missing: string[] = [];
    for (const f of files) {
      for (const m of read(f).matchAll(/(?:^|[;{\s])(transition|animation):([^;{}]+);/g)) {
        for (const raw of topLevelParts(m[2]!)) {
          // `!important` must stay last (a token after it is invalid CSS and breaks the production build).
          if (/!important\s+\S/.test(raw)) missing.push(`${path.relative(VIZ, f)}: invalid after !important: ${raw}`);
          const part = raw.replace(/\s*!important$/, '');
          if (part === 'none') continue;
          if (!part.includes('var(--viz-ease)')) missing.push(`${path.relative(VIZ, f)}: ${m[1]}: ${raw}`);
        }
      }
    }
    expect(missing).toEqual([]);
  });

  it('has no other timing functions and no looping, alternating or bouncing animation', () => {
    const bad: string[] = [];
    for (const f of files) {
      const css = read(f);
      for (const word of [
        /\binfinite\b/,
        /\balternate\b/,
        /(?<![\w-])ease(-in|-out|-in-out)?\b/,
        /\blinear\b/,
        /\bbounce\b/,
      ]) {
        const hit = css.match(word);
        if (hit) bad.push(`${path.relative(VIZ, f)}: ${hit[0]}`);
      }
    }
    expect(bad).toEqual([]);
  });
});

/** Layout properties: animating them re-lays out every frame (VS-34 asks for transform and opacity, plus colour). */
const LAYOUT =
  /^(left|top|right|bottom|inset|width|height|min-width|min-height|max-width|max-height|margin(-\w+)?|padding(-\w+)?|all)$/;

describe('VS-34: the visualization animates transform and opacity (plus colour), never layout', () => {
  const files = cssFiles(VIZ);
  const read = (f: string) => readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

  it('has no transition on left/top/width/height (or other layout properties)', () => {
    const bad: string[] = [];
    for (const f of files) {
      const css = read(f);
      for (const m of css.matchAll(/(?:^|[;{\s])transition:([^;{}]+);/g)) {
        for (const part of topLevelParts(m[1]!)) {
          const prop = part.replace(/\s*!important$/, '').split(/\s+/)[0]!;
          if (LAYOUT.test(prop)) bad.push(`${path.relative(VIZ, f)}: transition: ${part}`);
        }
      }
      for (const m of css.matchAll(/(?:^|[;{\s])transition-property:([^;{}]+);/g)) {
        for (const prop of topLevelParts(m[1]!)) {
          if (LAYOUT.test(prop.trim())) bad.push(`${path.relative(VIZ, f)}: transition-property: ${prop}`);
        }
      }
    }
    expect(bad).toEqual([]);
  });

  it('has no keyframe animation of left/top/width/height (or other layout properties)', () => {
    const bad: string[] = [];
    for (const f of files) {
      const css = read(f);
      for (const k of css.matchAll(/@keyframes\s+([\w-]+)\s*\{((?:[^{}]*\{[^{}]*\})*[^{}]*)\}/g)) {
        for (const decl of k[2]!.matchAll(/([\w-]+)\s*:/g)) {
          if (LAYOUT.test(decl[1]!)) bad.push(`${path.relative(VIZ, f)}: @keyframes ${k[1]}: ${decl[1]}`);
        }
      }
    }
    expect(bad).toEqual([]);
  });

  it('the checks catch a layout transition and a layout keyframe', () => {
    expect(LAYOUT.test('left')).toBe(true);
    expect(LAYOUT.test('width')).toBe(true);
    expect(LAYOUT.test('transform')).toBe(false);
    expect(LAYOUT.test('opacity')).toBe(false);
    expect(LAYOUT.test('background-color')).toBe(false);
  });
});
