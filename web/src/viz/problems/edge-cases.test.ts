// @vitest-environment node
/**
 * Edge cases across all 13 problem modules, on the real content (content/problems/*\/meta.json):
 * - EC-7: every empty input §9 allows validates and gives a short valid trace (init, checks, return) per approach,
 *   and a valid explainer.
 * - EC-21: every explainer, on every example, drops the Watch out chapter when the problem has no watchOut (three
 *   chapters), and keeps it when it has one.
 * - FR-14 / EN-8: with the real watchOut and with none, every explainer has 6–20 frames on every example and on custom
 *   input, never repeats a frame back to back, and (with the watchOut) matches the output locked before the
 *   no-watchOut frames were written into each explainer.
 * - EN-25: explainer and trace narrations stay within 140 characters on 300 random valid inputs per problem.
 * - EC-9: the largest frame count any input within §9's limits reaches (the maximum inputs of e2e/problems.ts plus
 *   300 random valid inputs per problem), so the 2,000-frame guard's reach is known.
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { PROBLEMS } from '../../../e2e/problems';
import '../engine/schemas';
import {
  checkExplainer,
  checkTrace,
  deepEqual,
  EXPLAINER_MAX_FRAMES,
  EXPLAINER_MIN_FRAMES,
  MAX_FRAMES,
  type ResultComparator,
} from '../engine/checks';
import type { Json, ProblemInput, Scenario } from '../engine/types';
import { fitList } from './invert-binary-tree/explainer';
import { loadProblemModule, problemLoaders } from '.';

type Meta = {
  watchOut: string | null;
  examples: { input: ProblemInput; expected: Json; scenario: Scenario }[];
};
const meta = (slug: string): Meta =>
  JSON.parse(readFileSync(path.resolve(__dirname, '../../../../content/problems', slug, 'meta.json'), 'utf8')) as Meta;

const SLUGS = Object.keys(problemLoaders);

const EMPTY: [slug: string, input: ProblemInput][] = [
  ['valid-parentheses', { s: '' }],
  ['longest-substring-without-repeating-characters', { s: '' }],
  ['reverse-linked-list', { head: [] }],
  ['invert-binary-tree', { root: [] }],
  ['course-schedule', { numCourses: 1, prerequisites: [] }],
  ['longest-common-subsequence', { text1: '', text2: '' }],
  ['longest-common-subsequence', { text1: '', text2: 'abcdefgh' }],
  ['longest-common-subsequence', { text1: 'abc', text2: '' }],
];

const sorted = (v: Json | undefined) => JSON.stringify(Array.isArray(v) ? [...v].sort() : v);
const compareFor = (orderInsensitive: boolean): ResultComparator | undefined =>
  orderInsensitive ? (a, b) => sorted(a) === sorted(b) : undefined;

describe('EC-7: empty inputs where §9 allows them', () => {
  it.each(EMPTY)('%s %j: valid, and every approach gives a short init → checks → return trace', async (slug, input) => {
    const mod = (await loadProblemModule(slug))!;
    expect(mod.inputs.validate(input)).toEqual({ ok: true });
    const expected = mod.reference(input);
    for (const key of Object.keys(mod.approaches)) {
      const a = mod.approaches[key]!;
      const frames = a.trace(input);
      expect(frames[0]!.step, `${key} first step`).toBe('init');
      expect(frames.at(-1)!.step, `${key} last step`).toBe('return');
      expect(frames.length, `${key} frames`).toBeLessThanOrEqual(12);
      const violations = checkTrace(frames, {
        declaredPanels: a.panelKinds,
        expected,
        counterLabel: a.counterLabel,
        compareResult: compareFor(mod.orderInsensitive),
      });
      expect(violations, `${key}: ${JSON.stringify(violations)}`).toEqual([]);
    }
    const expl = mod.explainer({ input, expected, scenario: null, watchOut: meta(slug).watchOut });
    expect(checkExplainer(expl, { expected, hasWatchOut: meta(slug).watchOut !== null })).toEqual([]);
  });
});

describe('EC-21: a problem without watchOut has three chapters', () => {
  it.each(SLUGS)('%s: on every example and on custom input, no watchOut → no Watch out chapter', async (slug) => {
    const mod = (await loadProblemModule(slug))!;
    const m = meta(slug);
    const cases: { input: ProblemInput; expected: Json; scenario: Scenario | null }[] = [
      ...m.examples.map((e) => ({ input: e.input, expected: e.expected, scenario: e.scenario })),
      { input: m.examples[0]!.input, expected: m.examples[0]!.expected, scenario: null },
    ];
    for (const c of cases) {
      const without = mod.explainer({ ...c, watchOut: null });
      const chapters = [...new Set(without.map((f) => f.chapter))];
      expect(chapters).toEqual(['input', 'goal', 'answer']);
      expect(
        checkExplainer(without, {
          expected: c.expected,
          hasWatchOut: false,
          scenarioNarration: c.scenario?.narration ?? null,
          compareResult: compareFor(mod.orderInsensitive),
        }),
      ).toEqual([]);
      if (m.watchOut) {
        const withIt = mod.explainer({ ...c, watchOut: m.watchOut });
        expect([...new Set(withIt.map((f) => f.chapter))]).toEqual(['input', 'goal', 'answer', 'watch-out']);
      }
    }
  });
});

describe('EC-9: frame counts within §9 limits', () => {
  it.each(PROBLEMS.map((p) => [p.slug, p] as const))(
    '%s: the maximum input and 300 random valid inputs stay under the 2,000-frame guard',
    async (slug, p) => {
      const mod = (await loadProblemModule(slug))!;
      const inputs: ProblemInput[] = [p.maxInput as ProblemInput];
      for (let seed = 0; seed < 300; seed++) inputs.push(mod.inputs.randomValid(seed));
      let most = 0;
      for (const input of inputs) {
        expect(mod.inputs.validate(input)).toEqual({ ok: true });
        for (const a of Object.values(mod.approaches)) most = Math.max(most, a.trace(input).length);
      }
      // A guard that §9's limits cannot reach: the "too large to animate" path is covered by Problem.test.tsx.
      expect(most).toBeLessThanOrEqual(MAX_FRAMES);
    },
  );
});

/** Explainer output with the real watchOut on every example and on custom input, hashed before the change (S26); re-hashed for CR-1 where an example input changed. */
const WATCH_OUT_HASHES: Record<string, string> = {
  'two-sum': '971d78d1d7396806',
  'valid-parentheses': '8e602a98eb678ea9',
  'best-time-to-buy-and-sell-stock': 'c0b7a57ac21bf48b',
  'search-in-rotated-sorted-array': '793380e5dc1cd456',
  'reverse-linked-list': 'c534e5f078635c2a',
  'climbing-stairs': '8346c07a4c22433b',
  'longest-substring-without-repeating-characters': '0cbcf5454a7ffcbb',
  'invert-binary-tree': '950b683e1e1fdc92',
  'longest-common-subsequence': '6ca023d9e76d705f',
  'merge-intervals': '38e5ae6662b01bef',
  'top-k-frequent-elements': 'c0268ae454ee86f5',
  'number-of-islands': '42f30e22eafb37a9',
  'course-schedule': '0760a209070a5d61',
};

const exampleCases = (m: Meta) => [
  ...m.examples.map((e) => ({ input: e.input, expected: e.expected, scenario: e.scenario as Scenario | null })),
  { input: m.examples[0]!.input, expected: m.examples[0]!.expected, scenario: null },
];

describe('FR-14: 6–20 frames with and without a watchOut, written by each explainer', () => {
  it.each(SLUGS)('%s: every example and custom input, watchOut real and null', async (slug) => {
    const mod = (await loadProblemModule(slug))!;
    const m = meta(slug);
    for (const c of exampleCases(m)) {
      for (const watchOut of [m.watchOut, null]) {
        const frames = mod.explainer({ ...c, watchOut });
        const at = `${JSON.stringify(c.input)} watchOut=${watchOut !== null}`;
        expect(frames.length, at).toBeGreaterThanOrEqual(EXPLAINER_MIN_FRAMES);
        expect(frames.length, at).toBeLessThanOrEqual(EXPLAINER_MAX_FRAMES);
        frames.forEach((f, i) => {
          if (i > 0) expect(deepEqual(f, frames[i - 1]), `${at}: frame ${i} repeats frame ${i - 1}`).toBe(false);
        });
      }
    }
  });

  it.each(SLUGS)('%s: with the watchOut the output is unchanged', async (slug) => {
    const mod = (await loadProblemModule(slug))!;
    const m = meta(slug);
    const out = exampleCases(m).map((c) => mod.explainer({ ...c, watchOut: m.watchOut }));
    expect(createHash('sha256').update(JSON.stringify(out)).digest('hex').slice(0, 16)).toBe(WATCH_OUT_HASHES[slug]);
  });
});

describe('EN-25: narrations within 140 characters on random valid inputs', () => {
  it.each(SLUGS)('%s: explainer (watchOut real and null) and every approach trace, seeds 0..299', async (slug) => {
    const mod = (await loadProblemModule(slug))!;
    const m = meta(slug);
    const compareResult = compareFor(mod.orderInsensitive);
    for (let seed = 0; seed < 300; seed++) {
      const input = mod.inputs.randomValid(seed);
      const expected = mod.reference(input);
      for (const watchOut of [m.watchOut, null]) {
        const violations = checkExplainer(mod.explainer({ input, expected, scenario: null, watchOut }), {
          expected,
          hasWatchOut: watchOut !== null,
          compareResult,
        });
        expect(violations, `seed ${seed} watchOut=${watchOut !== null}: ${JSON.stringify(input)}`).toEqual([]);
      }
      for (const [key, a] of Object.entries(mod.approaches)) {
        const narration = checkTrace(a.trace(input), {
          declaredPanels: a.panelKinds,
          expected,
          counterLabel: a.counterLabel,
          compareResult,
        }).filter((v) => v.code === 'EN-25');
        expect(narration, `${key} seed ${seed}: ${JSON.stringify(input)}`).toEqual([]);
      }
    }
  });

  it('invert-binary-tree: a long level-order list is cut with … to fit 140 characters', async () => {
    const mod = (await loadProblemModule('invert-binary-tree'))!;
    const root = [3, 7, null, 16, 48, null, 69, 55, 8, null, null, 67, 47, null, null, null, null, 87, null, 83];
    const input = { root };
    const frames = mod.explainer({ input, expected: mod.reference(input), scenario: null, watchOut: null });
    for (const f of frames) expect([...f.narration].length).toBeLessThanOrEqual(140);
    expect(frames.some((f) => f.narration.includes('…]'))).toBe(true);
    expect(fitList('Short: ', [1, null, 2], '.')).toBe('Short: [1, null, 2].');
  });
});
