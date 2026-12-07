// @vitest-environment node
import { describe, expect, it } from 'vitest';
import '../../engine/schemas';
import './index';
import { checkSignatures } from '../../engine/checks';
import { assertProblemChecks } from '../../engine/testing';
import type { ArrayViewState } from '../../engine/schemas/array';
import type { BucketViewState } from '../../engine/schemas/bucket';
import type { HashMapViewState } from '../../engine/schemas/hashmap';
import type { HeapViewState } from '../../engine/schemas/heap';
import { validatePanel } from '../../engine/schemas/registry';
import type { Frame } from '../../engine/types';
import topK from './index';
import { MESSAGES, topKIsClear } from './inputs';

const watchOut = 'Return values, not counts. Any order is accepted.';
const ex1 = { nums: [4, 1, 4, 2, 1, 4, 3], k: 2 };
const ex1Names = { nums: { '1': 'Pasta', '2': 'Soup', '3': 'Salad', '4': 'Pizza' } };
const approaches = Object.entries(topK.approaches).map(([key, a]) => ({ key, ...a }));
const heapOf = (f: Frame | undefined) => f?.panels.heap as HeapViewState;
const bucketsOf = (f: Frame | undefined) => f?.panels.buckets as BucketViewState;

describe('top-k-frequent-elements problem checks (EN-8, EN-13–EN-15, EN-22, EN-24–EN-26)', () => {
  it('passes every engine check on the examples and 200 seeded random inputs', () => {
    const report = assertProblemChecks({
      slug: topK.slug,
      approaches,
      explainer: topK.explainer,
      reference: topK.reference,
      inputs: topK.inputs,
      orderInsensitive: topK.orderInsensitive,
      leadPanel: topK.leadPanel,
    });
    expect(report.stats.examples).toBe(3);
    expect(report.stats.randomInputs).toBe(200);
  });

  it('declares two different signatures (VS-41): panel sets and counters differ', () => {
    expect(checkSignatures(approaches)).toEqual([]);
    expect(topK.approaches.heap?.counterLabel).toBe('heap operations');
    expect(topK.approaches['bucket-sort']?.counterLabel).toBe('items placed');
  });
});

describe('top-k explainer (Input → Goal → Answer → Watch out)', () => {
  const frames = topK.explainer({
    input: ex1,
    expected: [4, 1],
    scenario: {
      icon: 'pizza',
      title: "Tonight's top 2 dishes",
      story: 'x',
      names: ex1Names,
      mapping: [
        ['nums', 'dishes ordered'],
        ['k', 'how many dishes to report'],
        ['answer', 'the dishes'],
      ],
      narration: { goal: 'G', answer: 'A', watchOut: 'W' },
    },
    watchOut,
  });

  it('plays 7 frames in chapter order with the k badge and scenario narration', () => {
    expect(frames.map((f) => f.chapter)).toEqual(['input', 'input', 'input', 'goal', 'answer', 'answer', 'watch-out']);
    expect(frames[0]?.enter).toBe(true);
    expect(frames[2]?.narration).toBe('k is 2: how many dishes to report.');
    expect(frames[3]).toMatchObject({
      narration: 'G',
      badge: { label: 'k', value: 2, emphasized: true },
      goal: 'the 2 tallest columns',
    });
    expect(frames[5]).toMatchObject({ narration: 'A', output: [4, 1] });
    expect(frames[6]).toMatchObject({ narration: 'W', output: [1, 4] });
  });

  it('groups equal values into columns as tall as their counts; the k tallest are found', () => {
    const groups = frames[1]?.panels.groups as BucketViewState;
    expect(groups.orient).toBe('columns');
    expect(groups.bins.map((b) => [b.id, b.label, b.items.length])).toEqual([
      ['4', '×3', 3],
      ['1', '×2', 2],
      ['2', '×1', 1],
      ['3', '×1', 1],
    ]);
    expect(groups.bins[0]?.items[0]?.name).toBe('Pizza');
    expect(frames[1]?.narration).toBe(
      'Equal values stack into one column each: 4 Pizza 3 times, 1 Pasta twice, 2 Soup once, 3 Salad once.',
    );
    const answer = frames[4]?.panels.groups as BucketViewState;
    expect(answer.bins.map((b) => b.state)).toEqual(['found', 'found', 'done', 'done']);
    expect((frames[4]?.panels.nums as ArrayViewState).cells.map((c) => c.state)).toEqual([
      'found',
      'found',
      'found',
      'done',
      'found',
      'found',
      'done',
    ]);
    expect(frames[4]?.narration).toBe('The 2 tallest: 4 Pizza 3 times, 1 Pasta twice.');
  });

  it('reads correctly without a scenario and keeps 6–20 frames on custom input', () => {
    const custom = topK.explainer({ input: { nums: [3, 3, 9], k: 1 }, expected: [3], scenario: null, watchOut });
    expect(custom[0]?.narration).toBe('nums is a list of 3 numbers; a value may appear more than once.');
    expect(custom.at(-2)?.narration).toBe('Return their values, [3]. Any order is accepted.');
    expect(custom.at(-1)?.narration).toBe('Any order is fine; the answer is unique.');
    for (let seed = 1; seed <= 40; seed++) {
      const input = topK.inputs.randomValid(seed);
      const f = topK.explainer({ input, expected: topK.reference(input), scenario: null, watchOut });
      expect(f.length).toBeGreaterThanOrEqual(6);
      expect(f.length).toBeLessThanOrEqual(20);
      for (const fr of f) expect([...fr.narration].length).toBeLessThanOrEqual(140);
    }
  });
});

describe('top-k heap trace (signature: a small heap guards the top k)', () => {
  const frames = topK.approaches.heap!.trace(ex1, { names: ex1Names });

  it('counts, pushes, sifts, evicts and collects in code order', () => {
    expect(frames.map((f) => f.step)).toEqual([
      'init',
      ...Array(7).fill('count'),
      'push',
      'push',
      'sift',
      'push',
      'sift',
      'evict',
      'push',
      'sift',
      'evict',
      'collect',
      'return',
    ]);
  });

  it('flies each value into its count row (value increments)', () => {
    expect(frames[1]?.effects).toEqual([
      { kind: 'fly', from: { panel: 'nums', id: '0' }, to: { panel: 'count', id: '4' }, label: '4' },
    ]);
    expect(frames[1]?.narration).toBe('4 (Pizza) is new: count it once.');
    expect((frames[6]?.panels.count as HashMapViewState).rows[0]).toEqual({
      key: 4,
      value: 3,
      state: 'active',
      name: 'Pizza',
    });
    expect(frames[6]?.narration).toBe('4 (Pizza) again: it has now appeared 3 times.');
  });

  it('pushes (count, value) with a fly, swaps up, and evicts the root labelled "evicted"', () => {
    const push = frames[9] as Frame;
    expect(push.effects).toEqual([
      { kind: 'fly', from: { panel: 'count', id: '1' }, to: { panel: 'heap', id: '1' }, label: '(2, 1)' },
    ]);
    expect(heapOf(push).items.map((i) => [i.id, i.state])).toEqual([
      ['4', 'default'],
      ['1', 'new'],
    ]);
    const sift = frames[10] as Frame;
    expect(sift.narration).toBe('Count 2 < 3: (2, 1) swaps up past (3, 4).');
    expect(heapOf(sift).items.map((i) => [i.id, i.sub, i.state])).toEqual([
      ['1', '×2', 'compare'],
      ['4', '×3', 'compare'],
    ]);
    const evict = frames[13] as Frame;
    expect(evict.keyMoment).toEqual({ label: 'Evicted the smallest' });
    expect(heapOf(evict).evicted).toEqual({ id: '2', value: 2, sub: '×1' });
    expect(heapOf(evict).items.map((i) => i.id)).toEqual(['1', '4']);
    expect(heapOf(evict).limit).toBe(2);
    expect(heapOf(evict).slots).toBe(3);
    expect(frames[16]).toMatchObject({ step: 'evict' });
    expect(frames[16]?.keyMoment).toBeUndefined();
  });

  it('collects the top k and ends on "Same answer, more work" against bucket sort', () => {
    expect(frames.at(-2)?.keyMoment).toEqual({ label: 'Top k ready' });
    expect(heapOf(frames.at(-2)).items.every((i) => i.state === 'found')).toBe(true);
    const last = frames.at(-1) as Frame;
    expect(last.result).toEqual([1, 4]);
    expect(last.counter).toEqual({ label: 'heap operations', value: 9 });
    expect(last.keyMoment).toEqual({ label: 'Same answer, more work' });
    expect(last.compare).toEqual({
      mine: 9,
      optimal: 4,
      mineLabel: 'Heap · 9 operations',
      optimalLabel: 'Bucket sort · 4 items placed',
    });
  });

  it('sifts the moved item down after an eviction when needed', () => {
    const f = topK.approaches.heap!.trace({ nums: [1, 1, 1, 2, 2, 3, 3, 3, 3, 4], k: 2 });
    expect(f.some((x) => x.step === 'evict' && x.narration.startsWith('Sift down'))).toBe(true);
    expect(f.at(-1)?.result).toEqual(expect.arrayContaining([3, 1]));
  });
});

describe('top-k bucket sort trace (signature: shelves by frequency)', () => {
  const frames = topK.approaches['bucket-sort']!.trace(ex1, { names: ex1Names });

  it('places each value on the shelf for its count, then reads from the top shelf down', () => {
    expect(frames.map((f) => f.step)).toEqual([
      'init',
      ...Array(7).fill('count'),
      ...Array(4).fill('place'),
      ...Array(5).fill('scan-shelf'),
      'take',
      'scan-shelf',
      'take',
      'return',
    ]);
    const place = frames[8] as Frame;
    expect(place.effects).toEqual([
      { kind: 'fly', from: { panel: 'count', id: '4' }, to: { panel: 'buckets', id: '4' }, label: '4' },
    ]);
    expect(place.narration).toBe('4 (Pizza) appears 3 times: put it on shelf 3.');
    expect(bucketsOf(place).bins[2]?.items).toEqual([{ id: '4', value: 4, state: 'new', name: 'Pizza' }]);
    expect(bucketsOf(place).bins).toHaveLength(7);
  });

  it('marks "Highest shelf first" and "k collected"; the freq tag points at the shelf being read', () => {
    const first = frames.find((f) => f.keyMoment?.label === 'Highest shelf first') as Frame;
    expect(first.narration).toBe('Shelf 3 holds [4]: it appears 3 times.');
    expect(bucketsOf(first).pointers).toEqual([{ name: 'freq', index: 2, primary: true }]);
    expect(bucketsOf(first).bins[2]?.state).toBe('range');
    const got = frames.at(-2) as Frame;
    expect(got.keyMoment).toEqual({ label: 'k collected' });
    expect(got.narration).toBe('Take 1 (Pasta): 2 of 2 collected.');
    const last = frames.at(-1) as Frame;
    expect(last.result).toEqual([4, 1]);
    expect(last.counter).toEqual({ label: 'items placed', value: 4 });
    expect(last.compare).toBeUndefined();
  });

  it('every frame is schema-valid for the new panel kinds', () => {
    for (const f of [...frames, ...topK.approaches.heap!.trace(ex1)]) {
      for (const p of Object.values(f.panels)) expect(validatePanel(p)).toMatchObject({ ok: true });
    }
  });
});

describe('top-k inputs (EN-21, EC-7)', () => {
  const v = topK.inputs.validate;
  it('accepts the examples and rejects each broken guarantee with its message', () => {
    expect(v(ex1)).toEqual({ ok: true });
    expect(v({ nums: [5], k: 1 })).toEqual({ ok: true });
    expect(v({ nums: [1, 2.5], k: 1 })).toEqual({ ok: false, errors: { nums: MESSAGES.numsFormat } });
    expect(v({ nums: Array.from({ length: 13 }, () => 1), k: 1 })).toEqual({
      ok: false,
      errors: { nums: MESSAGES.numsLength },
    });
    expect(v({ nums: [21, 1], k: 1 })).toEqual({ ok: false, errors: { nums: MESSAGES.numsRange } });
    expect(v({ nums: [-1, 1], k: 1 })).toEqual({ ok: false, errors: { nums: MESSAGES.numsRange } });
    expect(v({ nums: [1, 1, 2], k: 0 })).toEqual({ ok: false, errors: { k: MESSAGES.k } });
    expect(v({ nums: [1, 1, 2], k: 3 })).toEqual({ ok: false, errors: { k: MESSAGES.k } });
    expect(v({ nums: [1, 1, 2], k: 1.5 })).toEqual({ ok: false, errors: { k: MESSAGES.k } });
    expect(v({ nums: [1, 2, 2, 3, 3], k: 1 })).toEqual({
      ok: false,
      errors: { k: 'The top k values must be clear: no tie at position k' },
    });
    expect(v({ nums: [7, 7, 8, 9], k: 2 })).toEqual({ ok: false, errors: { k: MESSAGES.tie } });
  });

  it('rejects empty input (EC-7: nums needs at least one value)', () => {
    expect(v({ nums: [], k: 1 })).toMatchObject({ ok: false, errors: { nums: MESSAGES.numsLength } });
    expect(v(null)).toMatchObject({ ok: false });
  });

  it('tracers still give a short valid trace init … return [] on empty input', () => {
    for (const a of Object.values(topK.approaches)) {
      const frames = a.trace({ nums: [], k: 0 });
      expect(frames[0]?.step).toBe('init');
      expect(frames.at(-1)).toMatchObject({ step: 'return', result: [] });
      expect(frames.length).toBeLessThanOrEqual(4);
    }
  });

  it('generates random inputs inside the limits with a clear top k, deterministically', () => {
    for (let seed = 1; seed <= 300; seed++) {
      const input = topK.inputs.randomValid(seed);
      expect(v(input)).toEqual({ ok: true });
      expect(topKIsClear(input.nums as number[], input.k as number)).toBe(true);
    }
    expect(topK.inputs.randomValid(42)).toEqual(topK.inputs.randomValid(42));
  });

  it('result details name the value and how often it appears', () => {
    expect(topK.resultDetails(ex1, [4, 1], ex1Names)).toEqual(['4 → 3 times · Pizza', '1 → twice · Pasta']);
    expect(topK.resultDetails({ nums: [9, 9], k: 1 }, [9])).toEqual(['9 → twice']);
  });
});
