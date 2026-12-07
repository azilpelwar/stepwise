// @vitest-environment node
import { describe, expect, it } from 'vitest';
import '../../engine/schemas';
import '../../engine/schemas/dp';
import '../../engine/schemas/rtree';
import { checkSignatures } from '../../engine/checks';
import type { DPTableViewState } from '../../engine/schemas/dp';
import type { RecursionTreeViewState } from '../../engine/schemas/rtree';
import { assertProblemChecks } from '../../engine/testing';
import type { Frame } from '../../engine/types';
import { planCalls } from './calltree';
import climbingStairs, { LEAD_PANEL_EXEMPT } from './index';
import { MESSAGES } from './inputs';
import { climbSequences, visitedSteps } from './model';

const watchOut = '1 then 2 and 2 then 1 count as two different ways.';
const approaches = Object.entries(climbingStairs.approaches).map(([key, a]) => ({ key, ...a }));
const stairsOf = (f: { panels: Record<string, unknown> } | undefined) => f?.panels.stairs as DPTableViewState;
const treeOf = (f: Frame | undefined) => f?.panels.calls as RecursionTreeViewState;
const visible = (f: Frame | undefined) => treeOf(f).nodes.filter((n) => !n.hidden);

describe('climbing-stairs problem checks (EN-8, EN-9, EN-13–EN-15, EN-22, EN-24–EN-26)', () => {
  it('passes every engine check on the examples and 200 seeded random inputs', () => {
    const report = assertProblemChecks({
      slug: climbingStairs.slug,
      approaches,
      explainer: climbingStairs.explainer,
      reference: climbingStairs.reference,
      inputs: climbingStairs.inputs,
      leadPanel: climbingStairs.leadPanel,
      leadPanelExempt: LEAD_PANEL_EXEMPT,
    });
    expect(report.stats.examples).toBe(3);
    expect(report.stats.randomInputs).toBe(200);
  });

  it('declares three different signatures (VS-41)', () => {
    expect(checkSignatures(approaches)).toEqual([]);
  });

  it('the reference counts sequences for every allowed n', () => {
    const fib = [1, 1, 2, 3, 5, 8, 13, 21, 34];
    for (let n = 1; n <= 8; n++) {
      expect(climbingStairs.reference({ n })).toBe(fib[n]);
      expect(climbSequences(n)).toHaveLength(fib[n]!);
    }
  });
});

describe('climbing-stairs explainer (staircase, each way as a path)', () => {
  const frames = climbingStairs.explainer({ input: { n: 4 }, expected: 5, scenario: null, watchOut });

  it('plays Input → Goal → Answer (one path per way) → Watch out', () => {
    expect(frames.map((f) => f.chapter)).toEqual([
      'input',
      'input',
      'goal',
      'answer',
      'answer',
      'answer',
      'answer',
      'answer',
      'answer',
      'watch-out',
    ]);
    expect(stairsOf(frames[0])).toMatchObject({
      kind: 'dp',
      mode: 'stairs',
      colLabels: ['ground', '1', '2', '3', '4'],
    });
    expect(frames[0]?.enter).toBe(true);
    expect(frames[2]?.goal).toBe('1s and 2s that add up to 4');
    expect(frames[2]?.narration).toBe('Count the different sequences of 1-step and 2-step moves that reach the top.');
  });

  it('draws each of the 5 sequences as a path of hops, then outputs 5', () => {
    const paths = frames
      .filter((f) => f.chapter === 'answer' && stairsOf(f).paths.length)
      .map((f) => stairsOf(f).paths[0]);
    expect(paths.map((p) => p?.label)).toEqual(['1 + 1 + 1 + 1', '1 + 1 + 2', '1 + 2 + 1', '2 + 1 + 1', '2 + 2']);
    expect(paths[3]?.cells).toEqual(['0,0', '0,2', '0,3', '0,4']);
    expect(frames[3]?.narration).toBe('Way 1 of 5: 1 + 1 + 1 + 1 = 4.');
    expect(frames[8]?.output).toBe(5);
  });

  it('watch out shows 1 + 2 and 2 + 1 as two different paths', () => {
    const last = stairsOf(frames.at(-1));
    expect(last.paths.map((p) => p.label)).toEqual(['1 + 2', '2 + 1']);
    expect(frames.at(-1)?.narration).toBe('Order matters: 1+2 and 2+1 are different ways.');
  });

  it('for n = 8 shows the first 4 ways, then the count (6–20 frames)', () => {
    const big = climbingStairs.explainer({ input: { n: 8 }, expected: 34, scenario: null, watchOut });
    expect(big.length).toBeLessThanOrEqual(20);
    expect(big.filter((f) => stairsOf(f).paths.length === 1)).toHaveLength(4);
    expect(big.at(-2)?.narration).toBe('…and 30 more like these: 34 ways in all. Return 34.');
  });

  it('visitedSteps starts on the ground', () => {
    expect(visitedSteps([1, 2, 1])).toEqual([0, 1, 3, 4]);
  });
});

describe('climbing-stairs recursion (signature: the call tree explodes)', () => {
  const frames = climbingStairs.approaches.recursion!.trace({ n: 4 });

  it('calls, bases and combines in call order', () => {
    expect(frames.map((f) => f.step)).toEqual([
      'init',
      'call',
      'call',
      'call',
      'base',
      'call',
      'base',
      'combine',
      'call',
      'base',
      'combine',
      'return',
    ]);
    expect(frames[7]?.narration).toBe('climb(3) = climb(2) + climb(1) = 2 + 1 = 3.');
  });

  it('keeps the whole tree in every frame, unreached calls hidden, and counts calls', () => {
    expect(treeOf(frames[0]).nodes).toHaveLength(5);
    expect(visible(frames[0])).toHaveLength(0);
    expect(frames.map((f) => f.counter.value)).toEqual([0, 1, 2, 3, 3, 4, 4, 4, 5, 5, 5, 5]);
  });

  it('marks the repeated climb(2) with "Same work again" and a shared group letter', () => {
    const again = frames[8] as Frame;
    expect(again.keyMoment).toEqual({ label: 'Same work again' });
    const groups = visible(again)
      .filter((n) => n.group)
      .map((n) => [n.label, n.group]);
    expect(groups).toEqual([
      ['2', 'A'],
      ['2', 'A'],
    ]);
  });

  it('ends on "Same answer, more work" against bottom-up (D-025)', () => {
    const last = frames.at(-1) as Frame;
    expect(last.compare).toEqual({
      mine: 5,
      optimal: 3,
      mineLabel: 'Recursion · 5 calls',
      optimalLabel: 'Bottom-up · 3 steps filled',
    });
    expect(visible(last)[0]).toMatchObject({ state: 'found', value: 5 });
    expect(last.result).toBe(5);
  });

  it('n = 8 makes 41 calls and stays within the frame limit (EN-5)', () => {
    const big = climbingStairs.approaches.recursion!.trace({ n: 8 });
    expect(big.at(-1)?.counter.value).toBe(41);
    expect(big.length).toBeLessThan(200);
  });
});

describe('climbing-stairs memo (signature: the tree gets pruned)', () => {
  const frames = climbingStairs.approaches.memo!.trace({ n: 5 });

  it('turns repeated calls into memo stubs with a fly from the memo row', () => {
    const hit = frames.find((f) => f.step === 'memo-hit') as Frame;
    expect(hit.keyMoment).toEqual({ label: 'Memo hit' });
    const stub = visible(hit).find((n) => n.memo);
    expect(stub).toMatchObject({ label: '2', value: 2, memo: true });
    expect(hit.effects).toEqual([
      { kind: 'fly', from: { panel: 'memo', id: '0,1' }, to: { panel: 'calls', id: stub?.id }, label: '2' },
    ]);
    expect(frames.filter((f) => f.keyMoment?.label === 'Memo hit')).toHaveLength(1);
  });

  it('fills the memo row as answers are stored', () => {
    const memo = frames.at(-1)?.panels.memo as DPTableViewState;
    expect(memo.rows[0]?.cells.map((c) => c.value)).toEqual([1, 2, 3, 5, 8]);
    expect(memo.colLabels).toEqual(['1', '2', '3', '4', '5']);
    expect(frames.at(-1)?.counter.value).toBe(7);
    expect(frames.at(-1)?.compare?.mineLabel).toBe('Memo · 7 calls');
  });

  it('plans a pruned tree: 2n − 3 calls for n ≥ 3', () => {
    for (let n = 3; n <= 8; n++) expect(planCalls(n, true)).toHaveLength(2 * n - 3);
    expect(planCalls(8, false)).toHaveLength(41);
  });
});

describe('climbing-stairs bottom-up (signature: each step is the sum of the two below)', () => {
  const frames = climbingStairs.approaches['bottom-up']!.trace({ n: 4 });

  it('loops, combines and shifts with a and b as pointer tags', () => {
    expect(frames.map((f) => f.step)).toEqual([
      'init',
      'loop',
      'combine',
      'shift',
      'loop',
      'combine',
      'shift',
      'loop',
      'combine',
      'shift',
      'return',
    ]);
    expect(stairsOf(frames[0]).tags).toEqual([
      { name: 'a', col: 0 },
      { name: 'b', col: 1, primary: true },
    ]);
    expect(stairsOf(frames[3]).tags.map((t) => t.col)).toEqual([1, 2]);
  });

  it('draws two arrows from i − 1 and i − 2 into step i, which fills', () => {
    const combine = stairsOf(frames[5]);
    expect(combine.arrows).toEqual([
      { from: '0,1', to: '0,3', state: 'compare' },
      { from: '0,2', to: '0,3', state: 'compare' },
    ]);
    expect(combine.rows[0]?.cells.map((c) => c.value)).toEqual([1, 1, 2, 3, null]);
    expect(frames[5]?.keyMoment).toEqual({ label: 'Same rule every step' });
    expect(frames[5]?.narration).toBe('ways = a + b = 1 + 2 = 3 ways to reach step 3.');
  });

  it('returns the top step, found', () => {
    const last = frames.at(-1) as Frame;
    expect(last.result).toBe(5);
    expect(stairsOf(last).rows[0]?.cells.at(-1)).toEqual({ value: 5, state: 'found' });
    expect(last.counter).toEqual({ label: 'steps filled', value: 3 });
  });

  it('n = 1 needs no loop and still has a key moment (EN-4)', () => {
    const one = climbingStairs.approaches['bottom-up']!.trace({ n: 1 });
    expect(one.map((f) => f.step)).toEqual(['init', 'return']);
    expect(one.at(-1)?.keyMoment).toBeDefined();
  });

  it('key-moment labels are exactly "One step: nothing to fill" for n = 1 and "Same rule every step" otherwise', () => {
    const labels = (n: number) =>
      climbingStairs.approaches['bottom-up']!.trace({ n }).flatMap((f) => (f.keyMoment ? [f.keyMoment.label] : []));
    expect(labels(1)).toEqual(['One step: nothing to fill']);
    expect(labels(2)).toEqual(['Same rule every step']);
    expect(labels(4)).toEqual(['Same rule every step']);
  });
});

describe('climbing-stairs inputs (EN-21, EC-7)', () => {
  const v = climbingStairs.inputs.validate;
  it('accepts 1–8 and rejects everything else with the limit message', () => {
    for (let n = 1; n <= 8; n++) expect(v({ n })).toEqual({ ok: true });
    for (const n of [0, 9, -1, 2.5, '4', null]) expect(v({ n })).toEqual({ ok: false, errors: { n: MESSAGES.n } });
    expect(MESSAGES.n).toBe('n must be a whole number from 1 to 8.');
  });

  it('rejects empty input (EC-7)', () => {
    expect(v({})).toEqual({ ok: false, errors: { n: MESSAGES.n } });
    expect(v(null)).toMatchObject({ ok: false });
  });

  it('generates valid inputs deterministically', () => {
    for (let seed = 1; seed <= 100; seed++) expect(v(climbingStairs.inputs.randomValid(seed))).toEqual({ ok: true });
    expect(climbingStairs.inputs.randomValid(7)).toEqual(climbingStairs.inputs.randomValid(7));
  });

  it('result details read naturally', () => {
    expect(climbingStairs.resultDetails({ n: 4 }, 5)).toEqual(['5 ways to reach step 4']);
    expect(climbingStairs.resultDetails({ n: 1 }, 1)).toEqual(['1 way to reach step 1']);
  });
});
