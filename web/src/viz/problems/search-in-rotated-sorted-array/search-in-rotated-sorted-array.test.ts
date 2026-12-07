// @vitest-environment node
import { describe, expect, it } from 'vitest';
import '../../engine/schemas';
import { checkSignatures } from '../../engine/checks';
import { assertProblemChecks } from '../../engine/testing';
import type { ArrayViewState } from '../../engine/schemas/array';
import type { NeedState } from '../../engine/schemas/need';
import type { Frame } from '../../engine/types';
import problem from './index';
import { GOAL_TEXT, WATCH_OUT_TEXT } from './explainer';
import { MESSAGES, isRotatedSorted } from './inputs';
import { referenceSearch } from './reference';

const watchOut = "Exactly one rotation point. Return −1 when the target isn't there.";
const ex1 = { nums: [21, 22, 23, 1, 3, 5], target: 3 };
const ex2 = { nums: [40, 50, 60, 70, 10, 20, 30], target: 60 };
const numsOf = (f: { panels: Record<string, unknown> } | undefined) => f?.panels.nums as ArrayViewState;
const halfOf = (f: Frame | undefined) => f?.panels.half as NeedState;
const approaches = Object.entries(problem.approaches).map(([key, a]) => ({ key, ...a }));
const binary = problem.approaches['binary-search']!.trace;
const linear = problem.approaches['linear-scan']!.trace;

describe('search-in-rotated-sorted-array problem checks (EN-8, EN-13–EN-15, EN-22, EN-24–EN-26)', () => {
  it('passes every engine check on the examples and 200 seeded random inputs', () => {
    const report = assertProblemChecks({
      slug: problem.slug,
      approaches,
      explainer: problem.explainer,
      reference: problem.reference,
      inputs: problem.inputs,
      orderInsensitive: problem.orderInsensitive,
      leadPanel: problem.leadPanel,
    });
    expect(report.stats.examples).toBe(3);
    expect(report.stats.randomInputs).toBe(200);
  });

  it('declares two different signatures (VS-41): panel set and motions differ, the counter is shared', () => {
    expect(checkSignatures(approaches)).toEqual([]);
    expect(problem.approaches['linear-scan']!.counterLabel).toBe('cells read');
    expect(problem.approaches['binary-search']!.counterLabel).toBe('cells read');
  });
});

describe('explainer (§9 P05)', () => {
  const scenario = {
    icon: 'log',
    title: 'Find the 03:00 entry in a night log',
    story: 'x',
    mapping: [
      ['nums', 'logged hours, in log order'],
      ['target', 'the hour to find'],
      ['answer', 'the row'],
    ] as Array<[string, string]>,
    narration: { goal: 'G', answer: 'A', watchOut: 'W' },
  };
  const frames = problem.explainer({ input: ex1, expected: 4, scenario, watchOut });

  it('plays Input → Goal → Answer → Watch out in 7 frames, runs described on Input', () => {
    expect(frames.map((f) => f.chapter)).toEqual(['input', 'input', 'input', 'goal', 'answer', 'answer', 'watch-out']);
    expect(frames[0]?.enter).toBe(true);
    expect(frames[1]?.narration).toBe(
      'They climb from 21 to 23, then restart at 1: two rising runs, split at index 3.',
    );
    expect(frames[2]?.badge).toEqual({ label: 'target', value: 3 });
    expect(problem.explainerLayout[0]).toMatchObject({ panel: 'nums', options: { runs: true } });
  });

  it('goal, answer and watch-out use the scenario narration; output is the index', () => {
    expect(frames[3]).toMatchObject({ narration: 'G', badge: { emphasized: true } });
    expect(numsOf(frames[4]).cells.map((c) => c.state)).toEqual(['done', 'done', 'done', 'done', 'found', 'done']);
    expect(frames[5]).toMatchObject({ narration: 'A', output: 4 });
    expect(numsOf(frames[6]).arcs).toEqual([{ from: 2, to: 3, label: '23 → 1: the only drop', state: 'rejected' }]);
    expect(frames[6]?.narration).toBe('W');
  });

  it('reads correctly without a scenario, including −1 and unrotated input', () => {
    const miss = problem.explainer({ input: { nums: [1, 4, 9], target: 5 }, expected: -1, scenario: null, watchOut });
    expect(miss[1]?.narration).toBe('They climb from 1 to 9 in one run: rotated zero times.');
    expect(miss[3]?.narration).toBe(GOAL_TEXT);
    expect(miss[4]?.narration).toBe('5 is not in nums.');
    expect(miss[5]).toMatchObject({ narration: 'Return −1.', output: -1 });
    expect(miss[6]?.narration).toBe(WATCH_OUT_TEXT);
    expect(problem.resultDetails({ nums: [1, 4, 9], target: 5 }, -1)).toEqual(['not in nums']);
    expect(problem.resultDetails(ex1, 4)).toEqual(['index 4 → 3']);
  });
});

describe('binary search trace (signature: keep the half that can hold it)', () => {
  const frames = binary(ex1);

  it('follows the steps of the code on Example 1', () => {
    expect(frames.map((f) => f.step)).toEqual([
      'init',
      'loop',
      'mid',
      'left-sorted',
      'go-right',
      'loop',
      'mid',
      'found',
      'return',
    ]);
    expect(frames.at(-1)).toMatchObject({ result: 4, counter: { label: 'cells read', value: 2 } });
  });

  it('bands the sorted half, then folds the discarded half and turns it done', () => {
    const sorted = frames[3] as Frame;
    expect(sorted.keyMoment).toEqual({ label: 'Sorted half found' });
    expect(numsOf(sorted).ranges).toEqual([{ from: 0, to: 2, label: 'sorted', state: 'range' }]);
    expect(halfOf(sorted)).toEqual({
      kind: 'need',
      label: 'left half in order',
      equation: '21 ≤ 3 < 23 ?',
      chip: 'no',
    });
    const drop = frames[4] as Frame;
    expect(drop.effects).toEqual([{ kind: 'fold', panel: 'nums', from: '0', to: '2' }]);
    expect(numsOf(drop).folds).toEqual([{ from: 0, to: 2, edge: 'start' }]);
    expect(numsOf(drop).cells.map((c) => c.state)).toEqual(['done', 'done', 'done', 'default', 'default', 'default']);
    expect(numsOf(drop).pointers).toEqual([
      { name: 'lo', index: 3, primary: true },
      { name: 'hi', index: 5 },
    ]);
    expect(frames[7]?.keyMoment).toEqual({ label: 'Found' });
    expect(numsOf(frames[7]).pointers.map((p) => p.name)).toEqual(['lo', 'mid', 'hi']);
  });

  it('Example 2 visits the right-sorted branch and folds both ends', () => {
    const f = binary(ex2);
    expect(f.map((x) => x.step)).toEqual([
      'init',
      'loop',
      'mid',
      'left-sorted',
      'go-left',
      'loop',
      'mid',
      'right-sorted',
      'go-right',
      'loop',
      'mid',
      'found',
      'return',
    ]);
    const right = f[7] as Frame;
    expect(halfOf(right)).toMatchObject({ label: 'right half in order', equation: '50 < 60 ≤ 60 ?', chip: 'yes' });
    expect(numsOf(f[8]).folds).toEqual([
      { from: 0, to: 1, edge: 'start' },
      { from: 3, to: 6, edge: 'end' },
    ]);
    expect(f.filter((x) => x.keyMoment?.label === 'Sorted half found')).toHaveLength(1);
  });

  it('a missing target empties the range and returns −1 with every cell folded', () => {
    const f = binary({ nums: [9, 2, 4, 6], target: 5 });
    const last = f.at(-1) as Frame;
    expect(last).toMatchObject({ step: 'return', result: -1 });
    expect(numsOf(last).cells.every((c) => c.state === 'done')).toBe(true);
    expect(f.at(-2)?.step).toBe('loop');
  });
});

describe('linear scan trace (signature: read every cell)', () => {
  it('reads cells left to right and ends on the comparison bars (D-025)', () => {
    const f = linear(ex1);
    expect(f.map((x) => x.step)).toEqual(['init', ...Array<string[]>(5).fill(['loop', 'check']).flat(), 'return']);
    expect(numsOf(f[2]).cells[0]?.state).toBe('compare');
    expect(numsOf(f[3]).cells[0]?.state).toBe('done');
    expect(f.at(-2)?.keyMoment).toEqual({ label: 'Found' });
    const last = f.at(-1) as Frame;
    expect(last.keyMoment).toEqual({ label: 'Same answer, more work' });
    expect(last.compare).toEqual({
      mine: 5,
      optimal: 2,
      mineLabel: 'Linear scan · 5 cells read',
      optimalLabel: 'Binary search · 2 cells read',
    });
    expect(last.narration).toBe('Return 4 after 5 cells read; binary search reads 2 here.');
    expect(f.every((x) => !x.effects?.length)).toBe(true);
  });

  it('marks "Not here" on the last read when the target is missing', () => {
    const f = linear({ nums: [9, 2, 4, 6], target: 5 });
    expect(f.at(-2)?.keyMoment).toEqual({ label: 'Not here' });
    expect(f.at(-1)).toMatchObject({ result: -1, compare: { mine: 4 } });
  });
});

describe('inputs (EN-21, EC-7)', () => {
  const v = problem.inputs.validate;
  it('accepts valid rotated lists and rejects each broken guarantee with its message', () => {
    expect(v(ex1)).toEqual({ ok: true });
    expect(v({ nums: [8], target: 8 })).toEqual({ ok: true });
    expect(v({ nums: [1, 2, 3], target: 99 })).toEqual({ ok: true });
    expect(v({ nums: [1, 2.5], target: 3 })).toEqual({ ok: false, errors: { nums: MESSAGES.numsFormat } });
    expect(v({ nums: Array.from({ length: 13 }, (_, k) => k), target: 1 })).toEqual({
      ok: false,
      errors: { nums: MESSAGES.numsLength },
    });
    expect(v({ nums: [100, 1], target: 1 })).toEqual({ ok: false, errors: { nums: MESSAGES.numsRange } });
    expect(v({ nums: [1, 2], target: 100 })).toEqual({ ok: false, errors: { target: MESSAGES.target } });
    const rotated = 'Values must be distinct and form a sorted list rotated once';
    expect(v({ nums: [3, 3, 4], target: 3 })).toEqual({ ok: false, errors: { nums: rotated } });
    expect(v({ nums: [5, 1, 4, 2], target: 1 })).toEqual({ ok: false, errors: { nums: rotated } });
    expect(v({ nums: [3, 4, 1, 5], target: 1 })).toEqual({ ok: false, errors: { nums: rotated } });
    expect(v({ nums: [3, 2, 1], target: 1 })).toEqual({ ok: false, errors: { nums: rotated } });
  });

  it('rejects empty input (EC-7) and tracers still end on `return` with −1', () => {
    expect(v({ nums: [], target: 0 })).toEqual({ ok: false, errors: { nums: MESSAGES.numsLength } });
    expect(v(null)).toMatchObject({ ok: false });
    for (const a of Object.values(problem.approaches)) {
      const frames = a.trace({ nums: [], target: 0 });
      expect(frames[0]?.step).toBe('init');
      expect(frames.at(-1)).toMatchObject({ step: 'return', result: -1 });
    }
  });

  it('generates valid inputs deterministically, with hits and misses', () => {
    let misses = 0;
    for (let seed = 1; seed <= 300; seed++) {
      const input = problem.inputs.randomValid(seed);
      expect(v(input)).toEqual({ ok: true });
      expect(isRotatedSorted(input.nums as number[])).toBe(true);
      if (referenceSearch(input) === -1) misses++;
    }
    expect(misses).toBeGreaterThan(10);
    expect(misses).toBeLessThan(200);
    expect(problem.inputs.randomValid(7)).toEqual(problem.inputs.randomValid(7));
  });
});
