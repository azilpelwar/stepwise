// @vitest-environment node
import { describe, expect, it } from 'vitest';
import '../../engine/schemas';
import '../../engine/schemas/series';
import { checkSignatures } from '../../engine/checks';
import { assertProblemChecks } from '../../engine/testing';
import type { PairGridViewState } from '../../engine/schemas/pairgrid';
import type { SeriesViewState } from '../../engine/schemas/series';
import type { Frame } from '../../engine/types';
import stock from './index';
import { GOAL_TEXT } from './explainer';
import { LIMITS, MESSAGES } from './inputs';

const watchOut = 'You must buy before you sell. If no profit is possible, the answer is 0.';
const ex1 = { prices: [5, 2, 9, 4, 8] };
const ex1Names = { prices: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'] };
const seriesOf = (f: { panels: Record<string, unknown> } | undefined) => f?.panels.prices as SeriesViewState;
const approaches = Object.entries(stock.approaches).map(([key, a]) => ({ key, ...a }));

describe('best-time-to-buy-and-sell-stock problem checks (EN-8, EN-13–EN-15, EN-22, EN-24–EN-26)', () => {
  it('passes every engine check on the examples and 200 seeded random inputs', () => {
    const report = assertProblemChecks({
      slug: stock.slug,
      approaches,
      explainer: stock.explainer,
      reference: stock.reference,
      inputs: stock.inputs,
      orderInsensitive: stock.orderInsensitive,
      leadPanel: stock.leadPanel,
    });
    expect(report.stats.examples).toBe(3);
    expect(report.stats.randomInputs).toBe(200);
  });

  it('declares two different signatures (VS-41)', () => {
    expect(checkSignatures(approaches)).toEqual([]);
  });

  it('the reference agrees with a plain pair scan', () => {
    for (let seed = 1; seed <= 300; seed++) {
      const prices = stock.inputs.randomValid(seed).prices as number[];
      let best = 0;
      for (let b = 0; b < prices.length; b++)
        for (let s = b + 1; s < prices.length; s++) best = Math.max(best, prices[s]! - prices[b]!);
      expect(stock.reference({ prices })).toBe(best);
    }
  });
});

describe('explainer (§9 P03)', () => {
  const frames = stock.explainer({
    input: ex1,
    expected: 7,
    scenario: {
      icon: 'shoe',
      title: 'Resell a pair of sneakers',
      story: 'x',
      names: ex1Names,
      mapping: [
        ['prices', 'resale price each day'],
        ['answer', 'most profit'],
      ],
      narration: { goal: 'G', answer: 'A', watchOut: 'W' },
    },
    watchOut,
  });

  it('plays Input → Goal → Answer → Watch out in 6 frames; points enter with day names', () => {
    expect(frames.map((f) => f.chapter)).toEqual(['input', 'input', 'goal', 'answer', 'answer', 'watch-out']);
    expect(frames[0]?.enter).toBe(true);
    expect(frames[0]?.narration).toBe('prices holds the resale price each day, one value per day, oldest first.');
    expect(seriesOf(frames[0]).points.map((p) => p.name)).toEqual(ex1Names.prices);
  });

  it('shows the left-to-right time arrow from the second frame on (room kept before)', () => {
    expect(seriesOf(frames[0]).timeArrow).toEqual({ label: 'time', hidden: true });
    expect(seriesOf(frames[2]).timeArrow).toEqual({ label: 'time' });
    expect(frames[2]?.narration).toBe('G');
    expect(seriesOf(frames[2]).points.every((p) => p.state === 'compare')).toBe(true);
  });

  it('marks buy and sell `found` with a "+7" bracket and outputs 7', () => {
    const s = seriesOf(frames[3]);
    expect(s.points.map((p) => p.state)).toEqual(['done', 'found', 'found', 'done', 'done']);
    expect(s.brackets).toEqual([{ from: 1, to: 2, label: '+7', state: 'found' }]);
    expect(frames[3]?.narration).toBe('Buy Tue at 2, sell Wed at 9: 9 − 2 = 7.');
    expect(frames[4]?.output).toBe(7);
    expect(frames[4]?.narration).toBe('A');
  });

  it('ends on a rejected back-arrow from a later low to an earlier high', () => {
    const s = seriesOf(frames[5]);
    expect(s.arrows).toEqual([{ from: 3, to: 2, label: '+5: sell before buy', state: 'rejected' }]);
    expect(s.points[3]?.state).toBe('rejected');
    expect(frames[5]?.narration).toBe('W');
  });

  it('reads correctly without a scenario, uses the §9 goal line, and handles one day and falling prices', () => {
    const custom = stock.explainer({ input: { prices: [4, 1, 6] }, expected: 5, scenario: null, watchOut });
    expect(custom[0]?.narration).toBe('prices lists 3 daily prices, oldest first, starting at day 0.');
    expect(custom[2]?.narration).toBe(GOAL_TEXT);
    expect(custom[3]?.narration).toBe('Buy day 1 at 1, sell day 2 at 6: 6 − 1 = 5.');
    expect(custom[5]?.narration).toBe('Buying day 1 at 1 to sell day 0 at 4 would go back in time. Not allowed.');
    const one = stock.explainer({ input: { prices: [5] }, expected: 0, scenario: null, watchOut });
    expect(one.at(-1)?.narration).toBe("One day only: you can't buy and then sell later, so the answer is 0.");
    expect(seriesOf(one.at(-1)).arrows).toEqual([]);
    const rising = stock.explainer({ input: { prices: [1, 2, 3] }, expected: 2, scenario: null, watchOut });
    expect(seriesOf(rising.at(-1)).arrows).toEqual([{ from: 2, to: 0, label: 'sell before buy', state: 'rejected' }]);
    const falling = stock.explainer({ input: { prices: [9, 7, 4, 1] }, expected: 0, scenario: null, watchOut });
    expect(seriesOf(falling[3]).brackets).toEqual([]);
    expect(falling[4]?.output).toBe(0);
  });

  it('result details name the buy and sell days', () => {
    expect(stock.resultDetails(ex1, 7, ex1Names)).toEqual(['buy Tue at 2', 'sell Wed at 9']);
    expect(stock.resultDetails(ex1, 7)).toEqual(['buy day 1 at 2', 'sell day 2 at 9']);
    expect(stock.resultDetails({ prices: [9, 7, 4, 1] }, 0)).toEqual(['no trade makes money']);
  });
});

describe('one pass (signature: a falling floor)', () => {
  const frames = stock.approaches['one-pass']!.trace(ex1, { names: ex1Names });

  it('follows the code steps with key moments "New low" and "New best profit"', () => {
    expect(frames.map((f) => f.step)).toEqual([
      'init',
      'loop',
      'profit',
      'loop',
      'new-min',
      'loop',
      'profit',
      'update-best',
      'loop',
      'profit',
      'loop',
      'profit',
      'return',
    ]);
    expect(frames[4]?.keyMoment).toEqual({ label: 'New low' });
    expect(frames[7]?.keyMoment).toEqual({ label: 'New best profit' });
    expect(frames.at(-1)).toMatchObject({ result: 7, counter: { label: 'days read', value: 5 } });
  });

  it('drops the "min so far" reference line on a new low (same line id, so it slides)', () => {
    expect(seriesOf(frames[3]).lines).toEqual([{ id: 'low', kind: 'reference', value: 5, label: 'min so far = 5' }]);
    expect(seriesOf(frames[4]).lines).toEqual([{ id: 'low', kind: 'reference', value: 2, label: 'min so far = 2' }]);
    expect(frames[4]?.narration).toBe(
      '2 is below the old low of 5, so the floor drops to 2. Any later sale is best bought here.',
    );
  });

  it("brackets today's profit from the floor and keeps the best as a ghost", () => {
    expect(seriesOf(frames[6]).brackets).toEqual([{ from: 1, to: 2, label: '+7', state: 'compare' }]);
    expect(seriesOf(frames[7]).brackets).toEqual([{ from: 1, to: 2, label: '+7', state: 'found' }]);
    expect(seriesOf(frames[9]).brackets).toEqual([
      { from: 1, to: 2, label: 'best +7', state: 'ghost' },
      { from: 1, to: 3, label: '+2', state: 'compare' },
    ]);
    expect(seriesOf(frames[9]).pointers).toEqual([{ name: 'price', index: 3, primary: true }]);
    expect(frames.at(-1)?.narration).toBe('Return 7: buy Tue at 2, sell Wed at 9. 5 days, each read once.');
  });

  it('a falling series ends on "No profit: return 0" (EN-4 without a best)', () => {
    const f = stock.approaches['one-pass']!.trace({ prices: [3, 3] });
    expect(f.at(-1)).toMatchObject({ step: 'return', result: 0, keyMoment: { label: 'No profit: return 0' } });
  });

  it('the falling example (Example 3) has only "New low" key moments: no extra "No profit" moment', () => {
    const f = stock.approaches['one-pass']!.trace({ prices: [9, 7, 4, 1] });
    const labels = new Set(f.flatMap((fr) => (fr.keyMoment ? [fr.keyMoment.label] : [])));
    expect([...labels]).toEqual(['New low']);
    expect(f.at(-1)).toMatchObject({ step: 'return', result: 0 });
    expect(f.at(-1)?.keyMoment).toBeUndefined();
  });
});

describe('brute force (signature: every buy, every sell)', () => {
  const frames = stock.approaches['brute-force']!.trace(ex1, { names: ex1Names });

  it('draws a guide line at the buy price and a bracket per sell, filling the buy × sell grid', () => {
    const first = frames.find((f) => f.step === 'check-sell') as Frame;
    const s = seriesOf(first);
    expect(s.lines).toEqual([{ id: 'buy', kind: 'guide', value: 5, label: 'buy at 5' }]);
    expect(s.brackets).toEqual([{ from: 0, to: 1, label: '−3', state: 'rejected' }]);
    expect(s.pointers).toEqual([
      { name: 'buy', index: 0, primary: true },
      { name: 'sell', index: 1 },
    ]);
    expect(first.panels.pairs).toEqual({
      kind: 'pairgrid',
      n: 5,
      muteNegative: true,
      cells: [{ i: 0, j: 1, value: -3, state: 'active' }],
    });
    expect(first.narration).toBe('Sell on Tue at 2: 2 − 5 = -3, a loss.');
  });

  it('keeps the best as a ghost and ends on "Same answer, more work" with the comparison bars', () => {
    expect(frames.filter((f) => f.keyMoment?.label === 'New best').length).toBeGreaterThan(0);
    const last = frames.at(-1) as Frame;
    expect(last.keyMoment).toEqual({ label: 'Same answer, more work' });
    expect(last.compare).toEqual({
      mine: 10,
      optimal: 5,
      mineLabel: 'Brute force · 10 pairs',
      optimalLabel: 'One pass · 5 days',
    });
    expect(last.result).toBe(7);
    const grid = last.panels.pairs as PairGridViewState;
    expect(grid.cells).toHaveLength(10);
    expect(grid.cells.filter((c) => c.state === 'found')).toEqual([{ i: 1, j: 2, value: 7, state: 'found' }]);
    const mid = frames.find((f) => f.step === 'check-sell' && seriesOf(f).brackets?.some((b) => b.state === 'ghost'));
    expect(seriesOf(mid).brackets?.[0]).toMatchObject({ state: 'ghost', label: expect.stringMatching(/^best \+/) });
  });
});

describe('inputs (EN-21, EC-7, §9 limits)', () => {
  const v = stock.inputs.validate;
  it('accepts the limits and rejects each broken rule with its message', () => {
    expect(LIMITS.prices).toEqual({ minLength: 1, maxLength: 12, min: 0, max: 99 });
    expect(v({ prices: [0] })).toEqual({ ok: true });
    expect(v({ prices: Array.from({ length: 12 }, () => 99) })).toEqual({ ok: true });
    expect(v({ prices: [1, 2.5] })).toEqual({ ok: false, errors: { prices: MESSAGES.pricesFormat } });
    expect(v({ prices: Array.from({ length: 13 }, () => 1) })).toEqual({
      ok: false,
      errors: { prices: MESSAGES.pricesLength },
    });
    expect(v({ prices: [100] })).toEqual({ ok: false, errors: { prices: MESSAGES.pricesRange } });
    expect(v({ prices: [-1, 3] })).toEqual({ ok: false, errors: { prices: MESSAGES.pricesRange } });
    expect(v(null)).toMatchObject({ ok: false });
  });

  it('rejects an empty list (EC-7: at least one day is required)', () => {
    expect(v({ prices: [] })).toEqual({ ok: false, errors: { prices: MESSAGES.pricesLength } });
  });

  it('tracers still end on `return` with 0 for an empty list and for one day', () => {
    for (const a of Object.values(stock.approaches)) {
      for (const input of [{ prices: [] }, { prices: [42] }]) {
        const frames = a.trace(input);
        expect(frames[0]?.step).toBe('init');
        expect(frames.at(-1)).toMatchObject({ step: 'return', result: 0 });
      }
    }
  });

  it('generates valid random inputs deterministically', () => {
    for (let seed = 1; seed <= 300; seed++) expect(v(stock.inputs.randomValid(seed))).toEqual({ ok: true });
    expect(stock.inputs.randomValid(7)).toEqual(stock.inputs.randomValid(7));
  });
});
