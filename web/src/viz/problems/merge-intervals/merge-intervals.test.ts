// @vitest-environment node
import { describe, expect, it } from 'vitest';
import '../../engine/schemas';
import '../../engine/schemas/timeline';
import { checkSignatures } from '../../engine/checks';
import { validatePanel } from '../../engine/schemas/registry';
import type { SeriesViewState } from '../../engine/schemas/series';
import type { TimelineViewState } from '../../engine/schemas/timeline';
import { assertProblemChecks } from '../../engine/testing';
import type { Frame, Scenario } from '../../engine/types';
import { GOAL_LINE } from './explainer';
import mergeIntervals from './index';
import { MESSAGES } from './inputs';

const watchOut = 'Intervals that touch at an end point overlap and must merge.';
const ex1 = {
  intervals: [
    [9, 11],
    [14, 16],
    [10, 12],
    [15, 17],
    [18, 19],
  ],
};
const ex1Out = [
  [9, 12],
  [14, 17],
  [18, 19],
];
const ex2 = {
  intervals: [
    [2, 4],
    [4, 7],
  ],
};
const tl = (f: { panels: Record<string, unknown> } | undefined) => f?.panels.timeline as TimelineViewState;
const count = (f: { panels: Record<string, unknown> } | undefined) => f?.panels.count as SeriesViewState;
const approaches = Object.entries(mergeIntervals.approaches).map(([key, a]) => ({ key, ...a }));
const scenario: Scenario = {
  icon: 'calendar',
  title: 'Merge busy blocks in a calendar',
  story: 'x',
  mapping: [
    ['intervals', 'meetings as [start hour, end hour]'],
    ['answer', 'busy blocks'],
  ],
  narration: { goal: 'G', answer: 'A', watchOut: 'W' },
};

describe('merge-intervals problem checks (EN-8, EN-13–EN-15, EN-22, EN-24–EN-26)', () => {
  it('passes every engine check on the examples and 200 seeded random inputs', () => {
    const report = assertProblemChecks({
      slug: mergeIntervals.slug,
      approaches,
      explainer: mergeIntervals.explainer,
      reference: mergeIntervals.reference,
      inputs: mergeIntervals.inputs,
      orderInsensitive: mergeIntervals.orderInsensitive,
      leadPanel: mergeIntervals.leadPanel,
    });
    expect(report.stats.examples).toBe(3);
    expect(report.stats.randomInputs).toBe(200);
  });

  it('declares two different signatures (VS-41): panels, motions and counters all differ', () => {
    expect(checkSignatures(approaches)).toEqual([]);
    expect(mergeIntervals.approaches['sort-and-sweep']?.counterLabel).toBe('intervals read');
    expect(mergeIntervals.approaches['event-count']?.counterLabel).toBe('events read');
  });
});

describe('merge-intervals explainer (§9 P12)', () => {
  const frames = mergeIntervals.explainer({ input: ex1, expected: ex1Out, scenario, watchOut });

  it('plays Input → Goal → Answer → Watch out in 7 frames; bars drop in input order', () => {
    expect(frames.map((f) => f.chapter)).toEqual(['input', 'input', 'goal', 'goal', 'answer', 'answer', 'watch-out']);
    expect(frames[0]?.enter).toBe(true);
    expect(frames[0]?.narration).toBe(
      'intervals holds the meetings as [start hour, end hour]: one bar per interval, in input order.',
    );
    expect(tl(frames[0]).bars.map((b) => [b.start, b.end, b.lane])).toEqual([
      [9, 11, 0],
      [14, 16, 1],
      [10, 12, 2],
      [15, 17, 3],
      [18, 19, 4],
    ]);
    expect(tl(frames[0]).output).toEqual([]);
  });

  it('states the goal with the spec line and the scenario narration', () => {
    expect(frames[2]?.goal).toBe(GOAL_LINE);
    expect(frames[2]?.narration).toBe('G');
    expect(tl(frames[2]).bars.every((b) => b.state === 'compare')).toBe(true);
    expect(frames[3]?.narration).toBe(
      'For example, [9, 11] and [10, 12] share part of the line, so they belong together.',
    );
  });

  it('shows the merged bars found on the output lane, then the output list', () => {
    expect(tl(frames[4]).output.map((o) => [o.start, o.end, o.state])).toEqual([
      [9, 12, 'found'],
      [14, 17, 'found'],
      [18, 19, 'found'],
    ]);
    expect(frames[5]?.output).toEqual(ex1Out);
    expect(frames[5]?.narration).toBe('A');
    expect(mergeIntervals.resultDetails(ex1, ex1Out)).toEqual([
      '[9, 12] from [9, 11] + [10, 12]',
      '[14, 17] from [14, 16] + [15, 17]',
      '[18, 19] on its own',
    ]);
  });

  it('watch out: touching intervals merge (sweep marks the touch point)', () => {
    const touch = mergeIntervals.explainer({ input: ex2, expected: [[2, 7]], scenario: null, watchOut });
    const last = touch.at(-1);
    expect(last?.chapter).toBe('watch-out');
    expect(last?.narration).toBe(
      '[2, 4] ends at 4 where [4, 7] starts. Touching counts as overlapping, so they merge.',
    );
    expect(tl(last).sweep).toEqual({ at: 4, label: 'touch' });
    expect(tl(last).bars.map((b) => b.state)).toEqual(['found', 'found']);
    expect(tl(frames.at(-1)).sweep).toEqual({ at: 12, label: 'touch' });
  });

  it('custom inputs give 6–20 frames and read without a scenario (EN-10)', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const input = mergeIntervals.inputs.randomValid(seed);
      const f = mergeIntervals.explainer({
        input,
        expected: mergeIntervals.reference(input),
        scenario: null,
        watchOut,
      });
      expect(f.length).toBeGreaterThanOrEqual(6);
      expect(f.length).toBeLessThanOrEqual(20);
      for (const x of f) for (const p of Object.values(x.panels)) expect(validatePanel(p)).toMatchObject({ ok: true });
    }
    const one = mergeIntervals.explainer({
      input: { intervals: [[5, 6]] },
      expected: [[5, 6]],
      scenario: null,
      watchOut,
    });
    expect(one[0]?.narration).toBe(
      'intervals is a list of 1 interval, each [start, end]: one bar per interval, in input order.',
    );
    expect(one[3]?.narration).toBe('With a single interval there is nothing to combine.');
  });
});

describe('merge-intervals sort and sweep (signature: sort, then stretch)', () => {
  const frames = mergeIntervals.approaches['sort-and-sweep']!.trace(ex1);

  it('moves bars into start order, then sweeps with extend / start-new steps', () => {
    expect(frames.map((f) => f.step)).toEqual([
      'init',
      'sort',
      ...['loop', 'start-new'],
      ...['loop', 'extend'],
      ...['loop', 'start-new'],
      ...['loop', 'extend'],
      ...['loop', 'start-new'],
      'return',
    ]);
    expect(tl(frames[0]).bars.map((b) => b.lane)).toEqual([0, 1, 2, 3, 4]);
    expect(tl(frames[1]).bars.map((b) => b.lane)).toEqual([0, 2, 1, 3, 4]);
    expect(frames.at(-1)?.counter).toEqual({ label: 'intervals read', value: 5 });
  });

  it('stretches the current merged bar on an overlap and adds a bar after a gap', () => {
    const stretch = frames[5] as Frame;
    expect(stretch.keyMoment).toEqual({ label: 'Overlap: stretch' });
    expect(stretch.narration).toBe("Stretch the group's end from 11 to 12: it is now [9, 12].");
    expect(tl(stretch).output).toEqual([{ id: 'm0', start: 9, end: 12, state: 'active' }]);
    expect(tl(frames[4]).sweep).toEqual({ at: 10, label: 'start' });
    expect(frames[4]?.narration).toBe('Read [10, 12]. It starts at 10, before the group ends at 11: they overlap.');
    const gap = frames[7] as Frame;
    expect(gap.keyMoment).toEqual({ label: 'Gap: new interval' });
    expect(tl(gap).output.map((o) => o.state)).toEqual(['done', 'new']);
    expect(frames[6]?.narration).toBe('Read [14, 16]. It starts at 14, after the group ends at 12: there is a gap.');
  });

  it('returns the merged list with every output bar found', () => {
    const last = frames.at(-1) as Frame;
    expect(last.result).toEqual(ex1Out);
    expect(tl(last).output.every((o) => o.state === 'found')).toBe(true);
    expect(last.vars).toEqual([
      [
        'intervals',
        [
          [9, 11],
          [10, 12],
          [14, 16],
          [15, 17],
          [18, 19],
        ],
      ],
      ['merged', ex1Out],
      ['start', '—'],
      ['end', '—'],
    ]);
  });

  it('touching counts as overlap; a single interval ends on "Nothing to merge"', () => {
    const touch = mergeIntervals.approaches['sort-and-sweep']!.trace(ex2);
    expect(touch.map((f) => f.narration)).toContain(
      'Read [4, 7]. It starts at 4, exactly where the group ends: touching counts as overlap.',
    );
    const one = mergeIntervals.approaches['sort-and-sweep']!.trace({ intervals: [[5, 6]] });
    expect(one.filter((f) => f.keyMoment).map((f) => [f.step, f.keyMoment?.label])).toEqual([
      ['return', 'Nothing to merge'],
    ]);
  });
});

describe('merge-intervals event count (signature: +1 at a start, −1 at an end)', () => {
  const frames = mergeIntervals.approaches['event-count']!.trace(ex2);

  it('makes, sorts and reads events; starts before ends at the same point', () => {
    expect(frames.map((f) => f.step)).toEqual([
      'init',
      'make-events',
      'make-events',
      'sort-events',
      'open',
      'open',
      'close',
      'close',
      'return',
    ]);
    const sorted = tl(frames[3]).events ?? [];
    expect(sorted.map((e) => [e.id, e.order])).toEqual([
      ['s0', 1],
      ['e0', 3],
      ['s1', 2],
      ['e1', 4],
    ]);
    expect(frames[3]?.vars[0]).toEqual([
      'events',
      [
        [2, 1],
        [4, 1],
        [4, -1],
        [7, -1],
      ],
    ]);
    expect(frames.at(-1)?.counter).toEqual({ label: 'events read', value: 4 });
  });

  it('steps the count line up and down, flying each event into it', () => {
    expect(count(frames[2]).points).toEqual([]);
    expect(count(frames[7]).mode).toBe('step');
    expect(count(frames[7]).points.map((p) => [p.value, p.label])).toEqual([
      [1, '2'],
      [2, '4'],
      [1, '4'],
      [0, '7'],
    ]);
    expect(frames[5]?.effects).toEqual([
      { kind: 'fly', from: { panel: 'timeline', id: 's1' }, to: { panel: 'count', id: '1' }, label: '+1' },
    ]);
  });

  it('opens a span when the count leaves 0 and closes it when it returns to 0', () => {
    expect(frames[4]?.keyMoment).toEqual({ label: 'Span opens' });
    expect(frames[4]?.narration).toBe('+1 at 2: the count leaves 0, so a merged span opens at 2.');
    expect(tl(frames[4]).output).toEqual([{ id: 'm0', start: 2, end: 2, state: 'new' }]);
    expect(frames[6]?.keyMoment).toBeUndefined();
    expect(frames[7]?.keyMoment).toEqual({ label: 'Span closes' });
    expect(frames[7]?.narration).toBe('−1 at 7: the count is back to 0, so the span [2, 7] closes.');
  });

  it('Variables `merged` holds only closed spans; the open span shows on the output lane only', () => {
    const ex1Frames = mergeIntervals.approaches['event-count']!.trace(ex1);
    const mergedOf = (f: Frame) => f.vars.find(([k]) => k === 'merged')?.[1];
    const sweep = ex1Frames.filter((f) => f.step === 'open' || f.step === 'close');
    const closedSoFar: number[][] = [];
    for (const f of sweep) {
      const closes = f.keyMoment?.label === 'Span closes';
      if (closes) closedSoFar.push([tl(f).output.at(-1)!.start, tl(f).output.at(-1)!.end]);
      expect(mergedOf(f)).toEqual(closedSoFar);
    }
    expect(closedSoFar).toEqual(ex1Out);
    const first = sweep[0] as Frame;
    expect(first.narration).toBe('+1 at 9: the count leaves 0, so a merged span opens at 9.');
    expect(mergedOf(first)).toEqual([]);
    expect(tl(first).output).toEqual([{ id: 'm0', start: 9, end: 9, state: 'new' }]);
  });

  it('ends on "Same answer, more memory" comparing stored entries (D-025: equal time complexity)', () => {
    const last = frames.at(-1) as Frame;
    expect(last.keyMoment).toEqual({ label: 'Same answer, more memory' });
    expect(last.compare).toEqual({
      mine: 5,
      optimal: 1,
      mineLabel: 'Event count · 5 entries',
      optimalLabel: 'Sort and sweep · 1 entry',
    });
    expect(last.result).toEqual([[2, 7]]);
  });
});

describe('merge-intervals inputs (EN-21, EC-7)', () => {
  const v = mergeIntervals.inputs.validate;

  it('accepts the limits and rejects each broken guarantee with its message', () => {
    expect(v({ intervals: [[0, 24]] })).toEqual({ ok: true });
    expect(v({ intervals: Array.from({ length: 8 }, () => [3, 3]) })).toEqual({ ok: true });
    expect(v({ intervals: [[1, 2, 3]] })).toEqual({ ok: false, errors: { intervals: MESSAGES.intervalsFormat } });
    expect(v({ intervals: [[1, 2.5]] })).toEqual({ ok: false, errors: { intervals: MESSAGES.intervalsFormat } });
    expect(v({ intervals: Array.from({ length: 9 }, () => [1, 2]) })).toEqual({
      ok: false,
      errors: { intervals: MESSAGES.intervalsLength },
    });
    expect(v({ intervals: [[-1, 2]] })).toEqual({ ok: false, errors: { intervals: MESSAGES.intervalsRange } });
    expect(v({ intervals: [[3, 25]] })).toEqual({ ok: false, errors: { intervals: MESSAGES.intervalsRange } });
    expect(v({ intervals: [[5, 4]] })).toEqual({ ok: false, errors: { intervals: MESSAGES.intervalsOrder } });
  });

  it('rejects empty input (EC-7: at least one interval), and tracers still end on `return` with []', () => {
    expect(v({ intervals: [] })).toEqual({ ok: false, errors: { intervals: MESSAGES.intervalsLength } });
    expect(v(null)).toMatchObject({ ok: false });
    for (const a of Object.values(mergeIntervals.approaches)) {
      const f = a.trace({ intervals: [] });
      expect(f[0]?.step).toBe('init');
      expect(f.at(-1)).toMatchObject({ step: 'return', result: [] });
      for (const x of f) for (const p of Object.values(x.panels)) expect(validatePanel(p)).toMatchObject({ ok: true });
    }
  });

  it('generates valid random inputs deterministically; the reference handles touching and gaps', () => {
    for (let seed = 1; seed <= 300; seed++) expect(v(mergeIntervals.inputs.randomValid(seed))).toEqual({ ok: true });
    expect(mergeIntervals.inputs.randomValid(7)).toEqual(mergeIntervals.inputs.randomValid(7));
    expect(
      mergeIntervals.reference({
        intervals: [
          [1, 2],
          [3, 4],
        ],
      }),
    ).toEqual([
      [1, 2],
      [3, 4],
    ]);
    expect(
      mergeIntervals.reference({
        intervals: [
          [3, 4],
          [1, 3],
          [4, 4],
        ],
      }),
    ).toEqual([[1, 4]]);
  });
});
