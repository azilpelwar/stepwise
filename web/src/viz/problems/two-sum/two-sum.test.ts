// @vitest-environment node
import { describe, expect, it } from 'vitest';
import '../../engine/schemas';
import { checkSignatures } from '../../engine/checks';
import { assertProblemChecks } from '../../engine/testing';
import type { ArrayViewState } from '../../engine/schemas/array';
import type { PairGridViewState } from '../../engine/schemas/pairgrid';
import type { Frame } from '../../engine/types';
import { hasProblemModule, loadProblemModule } from '../index';
import twoSum from './index';
import { MESSAGES, countPairs } from './inputs';

const meta = { watchOut: 'You may not use the same element twice.' };
const ex1 = { nums: [3, 8, 11, 5], target: 13 };
const ex1Names = { nums: ['Pens', 'Notebook', 'Mug', 'Socks'] };
const numsOf = (f: { panels: Record<string, unknown> } | undefined) => f?.panels.nums as ArrayViewState;
const approaches = Object.entries(twoSum.approaches).map(([key, a]) => ({ key, ...a }));

describe('two-sum problem checks (EN-8, EN-13–EN-15, EN-22, EN-24–EN-26)', () => {
  it('passes every engine check on the examples and 200 seeded random inputs', () => {
    const report = assertProblemChecks({
      slug: twoSum.slug,
      approaches,
      explainer: twoSum.explainer,
      reference: twoSum.reference,
      inputs: twoSum.inputs,
      orderInsensitive: twoSum.orderInsensitive,
      leadPanel: twoSum.leadPanel,
    });
    expect(report.stats.examples).toBe(3);
    expect(report.stats.randomInputs).toBe(200);
  });

  it('declares two different signatures (VS-41)', () => {
    expect(checkSignatures(approaches)).toEqual([]);
  });

  it('is registered in the lazy problem map', async () => {
    expect(hasProblemModule('two-sum')).toBe(true);
    expect((await loadProblemModule('two-sum'))?.slug).toBe('two-sum');
    expect(await loadProblemModule('nope')).toBeNull();
  });
});

describe('two-sum explainer (prototype frames)', () => {
  const frames = twoSum.explainer({
    input: ex1,
    expected: [1, 3],
    scenario: {
      icon: 'gift',
      title: 'Spend a gift card exactly',
      story: 'x',
      names: ex1Names,
      mapping: [
        ['nums', 'item prices'],
        ['target', 'gift card value'],
        ['answer', 'the two items to buy'],
      ],
      narration: { goal: 'G', answer: 'A', watchOut: 'W' },
    },
    watchOut: meta.watchOut,
  });

  it('plays Input → Goal → Answer → Watch out in 6 frames', () => {
    expect(frames.map((f) => f.chapter)).toEqual(['input', 'input', 'goal', 'answer', 'answer', 'watch-out']);
    expect(frames[0]?.narration).toBe('nums holds the item prices, one per position, starting at 0.');
    expect(frames[0]?.enter).toBe(true);
    expect(frames[0]?.badge).toBeUndefined();
    expect(frames[1]?.narration).toBe('target is 13: the gift card value.');
  });

  it('emphasizes the badge and shows "? + ? = 13" on the goal frame', () => {
    expect(frames[2]?.badge).toEqual({ label: 'target', value: 13, emphasized: true });
    expect(frames[2]?.goal).toBe('? + ? = 13');
    expect(frames[2]?.narration).toBe('G');
  });

  it('draws the found arc "8 + 5 = 13" and outputs [1, 3]', () => {
    const nums = numsOf(frames[3]);
    expect(nums.arcs).toEqual([{ from: 1, to: 3, label: '8 + 5 = 13', state: 'found' }]);
    expect(nums.cells.map((c) => c.state)).toEqual(['done', 'found', 'done', 'found']);
    expect(nums.cells[1]?.name).toBe('Notebook');
    expect(frames[3]?.narration).toBe('Notebook (8) + Socks (5) = 13.');
    expect(frames[4]?.output).toEqual([1, 3]);
    expect(twoSum.resultDetails(ex1, [1, 3], ex1Names)).toEqual(['index 1 → 8 · Notebook', 'index 3 → 5 · Socks']);
  });

  it('ends on a rejected self-loop "same position"', () => {
    const nums = numsOf(frames[5]);
    expect(nums.arcs).toEqual([{ from: 3, to: 3, label: '5 + 5: same position', state: 'rejected' }]);
    expect(frames[5]?.narration).toBe('W');
  });

  it('custom inputs with the problem watchOut always give 6 frames ending on Watch out (FR-14: 6–20)', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const input = twoSum.inputs.randomValid(seed);
      const frames = twoSum.explainer({
        input,
        expected: twoSum.reference(input),
        scenario: null,
        watchOut: meta.watchOut,
      });
      expect(frames.length).toBeGreaterThanOrEqual(6);
      expect(frames.length).toBeLessThanOrEqual(20);
      expect(frames.at(-1)?.chapter).toBe('watch-out');
    }
  });

  it('reads correctly without a scenario (custom input)', () => {
    const custom = twoSum.explainer({
      input: { nums: [4, 1, 6], target: 5 },
      expected: [0, 1],
      scenario: null,
      watchOut: meta.watchOut,
    });
    expect(custom[0]?.narration).toBe('nums is a list of 3 numbers. Each has a position, starting at 0.');
    expect(custom[3]?.narration).toBe('nums[0] + nums[1] = 4 + 1 = 5.');
    expect(custom[5]?.narration).toBe("A position can't pair with itself: nums[1] + nums[1] is not allowed.");
  });
});

describe('two-sum hash map trace (signature: remember, then look up in one jump)', () => {
  const frames = twoSum.approaches['hash-map']!.trace(ex1, { names: ex1Names });

  it('follows the prototype steps and narration', () => {
    expect(frames.map((f) => f.step)).toEqual([
      'init',
      ...['loop', 'compute-need', 'lookup', 'insert'],
      ...['loop', 'compute-need', 'lookup', 'insert'],
      ...['loop', 'compute-need', 'lookup', 'insert'],
      ...['loop', 'compute-need', 'lookup'],
      'return',
    ]);
    expect(frames[2]?.narration).toBe('Its partner would have to be 13 − 3 = 10.');
    expect(frames[4]?.narration).toBe('Remember 3 → 0 (Pens) in seen, so a later number can find it.');
    expect(frames.at(-1)?.narration).toBe('Return [1, 3]. One pass, 4 lookups.');
    expect(frames.at(-1)?.result).toEqual([1, 3]);
    expect(frames.at(-1)?.counter).toEqual({ label: 'lookups in seen', value: 4 });
  });

  it('shows the need row with the probe chip', () => {
    expect(frames[0]?.panels.need).toEqual({ kind: 'need', equation: 'need = target − num', chip: null });
    expect(frames[1]?.panels.need).toEqual({
      kind: 'need',
      label: 'partner needed',
      equation: 'need = 13 − 3 =',
      chip: null,
    });
    expect(frames[2]?.panels.need).toMatchObject({ chip: 10 });
  });

  it('flies the probe to the miss row, the insert into a new row, and links the hit to the partner cell', () => {
    expect(frames[3]?.effects).toEqual([
      { kind: 'fly', from: { panel: 'need', id: 'probe' }, to: { panel: 'seen', id: '~miss' }, label: '10' },
    ]);
    expect(frames[3]?.panels.seen).toMatchObject({ miss: 10 });
    expect(frames[4]?.effects).toEqual([
      { kind: 'fly', from: { panel: 'nums', id: '0' }, to: { panel: 'seen', id: '3' }, label: '3→0' },
    ]);
    expect(frames[4]?.panels.seen).toMatchObject({ rows: [{ key: 3, value: 0, state: 'new', name: 'Pens' }] });
    const hit = frames.at(-2) as Frame;
    expect(hit.keyMoment).toEqual({ label: 'Found the pair' });
    expect(hit.narration).toBe('8 is already in seen at index 1 (Notebook). No scanning: one lookup found it.');
    expect(hit.effects?.map((e) => e.kind)).toEqual(['fly', 'link']);
    expect(hit.effects?.[1]).toEqual({
      kind: 'link',
      from: { panel: 'seen', id: '8' },
      to: { panel: 'nums', id: '1' },
      state: 'found',
    });
    // The link is drawn only on the key moment; the return frame (with the result card) has no effects.
    expect(frames.at(-1)?.effects).toEqual([]);
    expect(frames.filter((f) => f.effects?.some((e) => e.kind === 'link'))).toEqual([hit]);
  });
});

describe('two-sum brute force trace (signature: every pair, visibly)', () => {
  const frames = twoSum.approaches['brute-force']!.trace(ex1, { names: ex1Names });

  it('checks pairs with arcs and fills the pair grid', () => {
    expect(frames.map((f) => f.step)).toEqual([
      'init',
      'loop-i',
      'check',
      'check',
      'check',
      'loop-i',
      'check',
      'check',
      'return',
    ]);
    const first = numsOf(frames[2]);
    expect(first.arcs).toEqual([{ from: 0, to: 1, label: '3 + 8 = 11 ≠ 13', state: 'compare' }]);
    expect(first.pointers).toEqual([
      { name: 'i', index: 0, primary: true },
      { name: 'j', index: 1 },
    ]);
    expect(frames[2]?.narration).toBe('3 + 8 = 11, not 13. Next pair.');
    const found = frames.at(-2) as Frame;
    expect(found.keyMoment).toEqual({ label: 'Found the pair' });
    expect((found.panels.pairs as PairGridViewState).cells.map((c) => c.state)).toEqual([
      'done',
      'done',
      'done',
      'done',
      'found',
    ]);
  });

  it('ends on "Same answer, more work" with the comparison bars (D-025)', () => {
    const last = frames.at(-1) as Frame;
    expect(last.keyMoment).toEqual({ label: 'Same answer, more work' });
    expect(last.compare).toEqual({
      mine: 5,
      optimal: 4,
      mineLabel: 'Brute force · 5 checks',
      optimalLabel: 'Hash map · 4 lookups',
    });
    expect(last.narration).toBe('Return [1, 3]. That took 5 pair checks; the hash map needs 4 lookups here.');
    expect(last.result).toEqual([1, 3]);
  });
});

describe('two-sum inputs (EN-21, EC-7)', () => {
  const v = twoSum.inputs.validate;
  it('accepts the examples and rejects each broken guarantee with its message', () => {
    expect(v({ nums: [4, 4], target: 8 })).toEqual({ ok: true });
    expect(v({ nums: [1, 2, 3], target: 4 })).toEqual({ ok: true });
    expect(v({ nums: [1, 2.5], target: 3 })).toEqual({ ok: false, errors: { nums: MESSAGES.numsFormat } });
    expect(v({ nums: [1], target: 2 })).toEqual({ ok: false, errors: { nums: MESSAGES.numsLength } });
    expect(v({ nums: Array.from({ length: 13 }, (_, k) => k), target: 1 })).toEqual({
      ok: false,
      errors: { nums: MESSAGES.numsLength },
    });
    expect(v({ nums: [100, 1], target: 101 })).toEqual({ ok: false, errors: { nums: MESSAGES.numsRange } });
    expect(v({ nums: [1, 2], target: 199 })).toEqual({ ok: false, errors: { target: MESSAGES.target } });
    expect(v({ nums: [1, 2], target: 1.5 })).toEqual({ ok: false, errors: { target: MESSAGES.target } });
    expect(v({ nums: [1, 2], target: 9 })).toEqual({
      ok: false,
      errors: { nums: 'Input must have exactly one pair that adds up to the target' },
    });
    expect(v({ nums: [1, 4, 2, 3], target: 5 })).toEqual({ ok: false, errors: { nums: MESSAGES.onePair } });
  });

  it('rejects empty input (EC-7: empty nums is not allowed for Two Sum)', () => {
    expect(v({ nums: [], target: 0 })).toEqual({ ok: false, errors: { nums: MESSAGES.numsLength } });
    expect(v(null)).toMatchObject({ ok: false });
  });

  it('tracers still end on `return` with [] when no pair exists', () => {
    for (const a of Object.values(twoSum.approaches)) {
      for (const input of [
        { nums: [], target: 0 },
        { nums: [1, 2], target: 9 },
      ]) {
        const frames = a.trace(input);
        expect(frames[0]?.step).toBe('init');
        expect(frames.at(-1)).toMatchObject({ step: 'return', result: [] });
      }
    }
  });

  it('generates random inputs inside the limits with exactly one pair, deterministically', () => {
    for (let seed = 1; seed <= 300; seed++) {
      const input = twoSum.inputs.randomValid(seed);
      expect(v(input)).toEqual({ ok: true });
      expect(countPairs(input.nums as number[], input.target as number)).toBe(1);
    }
    expect(twoSum.inputs.randomValid(42)).toEqual(twoSum.inputs.randomValid(42));
  });
});

describe('two-sum labels with negative operands (par, like the hash-map equation)', () => {
  const ex2 = { nums: [-3, 6, 1, 9], target: 7 };

  it('Example 2: arc labels and narration read naturally with a negative left operand', () => {
    const expl = twoSum.explainer({ input: ex2, expected: [1, 2], scenario: null, watchOut: meta.watchOut });
    expect(numsOf(expl[3]).arcs?.[0]?.label).toBe('6 + 1 = 7');
    const brute = twoSum.approaches['brute-force']!.trace(ex2);
    const first = brute.find((f) => numsOf(f).arcs?.length);
    expect(numsOf(first).arcs?.[0]?.label).toBe('-3 + 6 = 3 ≠ 7');
  });

  it('a negative right operand is parenthesized in arcs, narration and the watch-out', () => {
    const input = { nums: [5, -2, 9], target: 3 };
    const expl = twoSum.explainer({ input, expected: [0, 1], scenario: null, watchOut: meta.watchOut });
    expect(numsOf(expl[3]).arcs?.[0]?.label).toBe('5 + (-2) = 3');
    expect(expl[3]?.narration).toBe('nums[0] + nums[1] = 5 + (-2) = 3.');
    expect(numsOf(expl.at(-1)).arcs?.[0]?.label).toBe('-2 + (-2): same position');
    const brute = twoSum.approaches['brute-force']!.trace(input);
    const labels = brute.flatMap((f) => numsOf(f).arcs?.map((a) => a.label) ?? []);
    expect(labels).toContain('5 + (-2) = 3');
    expect(brute.map((f) => f.narration)).toContain('5 + (-2) = 3. This pair works.');
  });
});
