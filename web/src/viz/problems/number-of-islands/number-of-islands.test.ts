// @vitest-environment node
import { describe, expect, it } from 'vitest';
import '../../engine/schemas';
import '../../engine/schemas/grid';
import '../../engine/schemas/queue';
import '../../engine/schemas/calls';
import { checkSignatures, checkTrace } from '../../engine/checks';
import { assertProblemChecks } from '../../engine/testing';
import type { CallStackViewState } from '../../engine/schemas/calls';
import { gridStateSchema, type GridViewState } from '../../engine/schemas/grid';
import type { QueueViewState } from '../../engine/schemas/queue';
import type { Frame, Scenario } from '../../engine/types';
import problem from './index';
import { MESSAGES } from './inputs';
import { dfsPeakDepth, islandsOf } from './model';

const watchOut = "Only up, down, left and right connect. Diagonals don't.";
const ex1 = { grid: ['11000', '11010', '00100', '00011'] };
type WithPanels = { panels: Record<string, unknown> } | undefined;
const gridOf = (f: WithPanels) => f?.panels.grid as GridViewState;
const callsOf = (f: WithPanels) => f?.panels.calls as CallStackViewState;
const queueOf = (f: WithPanels) => f?.panels.queue as QueueViewState;
/** One string per row: the first letter of each cell's state (d default, a active, c compare, r range, o done, f found, x rejected, n new). */
const LETTER: Record<string, string> = {
  default: '.',
  active: 'a',
  compare: 'c',
  range: 'r',
  done: 'o',
  found: 'f',
  rejected: 'x',
  new: 'n',
  ghost: 'g',
};
const states = (s: GridViewState) => s.cells.map((row) => row.map((c) => LETTER[c.state]).join(''));
const labels = (s: GridViewState) =>
  s.cells.map((row) => row.map((c) => (c.label === undefined ? '.' : String(c.label))).join(''));
const rings = (s: GridViewState) =>
  s.cells.map((row) => row.map((c) => (c.ring === undefined ? '.' : String(c.ring))).join(''));
const tags = (s: GridViewState) => Object.fromEntries(s.pointers.map((p) => [p.name, `${p.r},${p.c}`]));
const approaches = Object.entries(problem.approaches).map(([key, a]) => ({ key, ...a }));
const dfs = problem.approaches['dfs-flood']!;
const bfs = problem.approaches['bfs-flood']!;

describe('number-of-islands problem checks (EN-8, EN-13–EN-15, EN-22, EN-24–EN-26)', () => {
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

  it('declares two different signatures (VS-41): panel sets and motions differ, the counter is shared', () => {
    expect(checkSignatures(approaches)).toEqual([]);
    expect(dfs.counterLabel).toBe('cells visited');
    expect(bfs.counterLabel).toBe('cells visited');
    expect(dfs.effectKinds).toEqual(['connect']);
    expect(bfs.effectKinds).toEqual(['fly']);
  });

  it('the reference agrees with an independent flood on hand-made maps', () => {
    for (const [grid, n] of [
      [['101', '010', '101'], 5],
      [['0110', '1001', '1001', '0110'], 4],
      [['11111', '00001', '11111', '10000', '11111'], 1],
      [['1'], 1],
      [['0'], 0],
    ] as const) {
      expect(problem.reference({ grid: [...grid] })).toBe(n);
      expect(islandsOf(grid)).toHaveLength(n);
    }
  });
});

describe('number-of-islands explainer', () => {
  const scenario: Scenario = {
    icon: 'map',
    title: 'Count islands on a sailing chart',
    story: 'x',
    mapping: [
      ['grid', 'the sailing chart: 1 is land, 0 is sea'],
      ['answer', 'separate islands'],
    ],
    narration: { goal: 'G', answer: 'A', watchOut: 'W' },
  };
  const frames = problem.explainer({ input: ex1, expected: 4, scenario, watchOut });

  it('plays Input → Goal → Answer → Watch out in 6 frames; the grid fades in, then the land stands out', () => {
    expect(frames.map((f) => f.chapter)).toEqual(['input', 'input', 'goal', 'answer', 'answer', 'watch-out']);
    expect(frames[0]?.enter).toBe(true);
    // One colon only: the scenario meaning already says what 1 and 0 are.
    expect(frames[0]?.narration).toMatchInlineSnapshot(
      `"grid is the sailing chart: 1 is land, 0 is sea, 4 × 5 cells."`,
    );
    expect(gridOf(frames[0]).cells[0]?.map((c) => [c.value, c.water ?? false])).toEqual([
      ['1', false],
      ['1', false],
      ['0', true],
      ['0', true],
      ['0', true],
    ]);
    expect(frames[1]?.narration).toBe('8 cells are land, 12 are water.');
    expect(states(gridOf(frames[1]))).toEqual(['cc...', 'cc.c.', '..c..', '...cc']);
  });

  it('the goal joins every pair of land cells that touch along a side', () => {
    const goal = frames[2]!;
    expect(goal.narration).toBe('G');
    expect(goal.goal).toBe('Count groups of land connected up, down, left or right.');
    expect(gridOf(goal).links.map((l) => `${l.from}-${l.to}`)).toEqual([
      '0,0-0,1',
      '0,0-1,0',
      '0,1-1,1',
      '1,0-1,1',
      '3,3-3,4',
    ]);
  });

  it('answers with numbered islands and the count, then rejects a diagonal pair', () => {
    expect(labels(gridOf(frames[3]))).toEqual(['11...', '11.2.', '..3..', '...44']);
    expect(states(gridOf(frames[3]))).toEqual(['ff...', 'ff.f.', '..f..', '...ff']);
    expect(frames[3]?.narration).toBe(
      'Each group of touching land gets its own number: island 1 has 4 cells, island 2 has 1 cell, island 3 has 1 cell, island 4 has 2 cells.',
    );
    expect(frames[4]?.output).toBe(4);
    expect(frames[4]?.narration).toBe('A');
    const w = gridOf(frames[5]);
    expect(frames[5]?.narration).toBe('W');
    expect(w.links).toEqual([{ from: '1,1', to: '2,2', state: 'rejected', label: "diagonals don't connect" }]);
    expect(states(w)).toEqual(['ff...', 'fx.f.', '..x..', '...ff']);
    expect(frames[5]?.goal).toBe("diagonals don't connect");
    expect(problem.resultDetails(ex1, 4)).toEqual(['4 islands of 4, 1, 1, 2 cells']);
    expect(problem.resultDetails({ grid: ['000'] }, 0)).toEqual(['no land on the map']);
    expect(problem.resultDetails({ grid: ['1'] }, 1)).toEqual(['1 island of 1 cell']);
  });

  it('reads correctly without a scenario and uses the §9 watch-out line; no diagonal means no link', () => {
    const custom = problem.explainer({ input: { grid: ['111', '010', '111'] }, expected: 1, scenario: null, watchOut });
    expect(custom[0]?.narration).toBe(
      'grid is a map of 3 × 3 cells: 1 is land, 0 is water. Outside the map is water too.',
    );
    expect(custom.at(-1)?.narration).toBe(watchOut);
    // Every diagonal pair here is in one island: one is still shown, as not a connection ("corner only").
    expect(gridOf(custom.at(-1)).links).toEqual([{ from: '0,0', to: '1,1', state: 'rejected', label: 'corner only' }]);
    const sea = problem.explainer({ input: { grid: ['000', '000'] }, expected: 0, scenario: null, watchOut });
    expect(sea[1]?.narration).toBe('All 6 cells are water: there is no land on this map.');
    expect(sea[3]?.narration).toBe('No land means no islands.');
    expect(gridOf(sea.at(-1)).links).toEqual([]);
    expect(sea.at(-1)?.goal).toBe('');
  });

  it('Example 2 (one island): the watch-out rejects no cell the answer frame shows found, only the corner link', () => {
    const ex2 = problem.explainer({ input: { grid: ['111', '010', '111'] }, expected: 1, scenario: null, watchOut });
    const answer = gridOf(ex2[4]);
    const w = gridOf(ex2.at(-1));
    const clash = w.cells.flatMap((row, r) =>
      row
        .filter((c, k) => c.state === 'rejected' && answer.cells[r]?.[k]?.state === 'found')
        .map((_, k) => `${r},${k}`),
    );
    expect(clash).toEqual([]);
    expect(states(w)).toEqual(states(answer));
    expect(w.links).toHaveLength(1);
    expect(w.links[0]).toMatchObject({ state: 'rejected', label: 'corner only' });
  });

  it('every grid panel it draws is schema-valid, also for 1 × 1, 8 × 8 and one-row maps', () => {
    const full = Array.from({ length: 8 }, () => '11111111');
    const checker = Array.from({ length: 8 }, (_, r) => (r % 2 ? '01010101' : '10101010'));
    for (const grid of [['1'], ['0'], full, checker, ['10110111']]) {
      const f = problem.explainer({ input: { grid }, expected: problem.reference({ grid }), scenario: null, watchOut });
      expect(f.length).toBe(6);
      for (const frame of f) {
        expect(gridStateSchema.safeParse(frame.panels.grid).success).toBe(true);
        expect([...frame.narration].length).toBeLessThanOrEqual(140);
      }
    }
  });
});

describe('number-of-islands depth-first trace (signature: ink that runs deep first)', () => {
  const frames = dfs.trace(ex1);

  it('scans row by row; new land starts a flood that goes deep, backing up at dead ends', () => {
    expect(frames.map((f) => f.step).slice(0, 17)).toEqual([
      'init',
      'scan',
      'new-island',
      'visit', // (0, 0)
      'visit', // (1, 0) below
      'dead-end', // (2, 0) water
      'dead-end', // (0, 0) seen
      'visit', // (1, 1) right of (1, 0)
      'dead-end', // (2, 1) water
      'visit', // (0, 1) above
      'dead-end',
      'dead-end',
      'dead-end',
      'dead-end', // (1, 1) seen, (0, 2) water, (0, 0) seen; then (1, 2) water
      'dead-end',
      'dead-end', // back in (0, 0): right (0, 1) seen … and so on
      'scan',
    ]);
    expect(frames[2]?.keyMoment).toEqual({ label: 'New island' });
    expect(frames[3]?.narration).toBe(
      'visit(0, 0) marks it island 1, then tries below, above, right and left, going as deep as it can.',
    );
    expect(frames[4]?.narration).toBe('(1, 0), below (0, 0), is unvisited land: go deeper and mark it island 1.');
    expect(frames[5]?.narration).toBe('(2, 0) below is water: a dead end. Back to (1, 0).');
    expect(frames[6]?.narration).toBe('(0, 0) above is already island 1: a dead end. Back to (1, 0).');
  });

  it('draws the open call path over the grid and the calls on the stack', () => {
    const deep = frames[9]!; // visit (0, 1): path (0,0) → (1,0) → (1,1) → (0,1)
    expect(gridOf(deep).path).toEqual({ cells: ['0,0', '1,0', '1,1', '0,1'], state: 'compare' });
    expect(callsOf(deep).frames.map((f) => f.args)).toEqual(['0, 0', '1, 0', '1, 1', '0, 1']);
    expect(states(gridOf(deep))).toEqual(['ra...', 'rr...', '.....', '.....']);
    expect(labels(gridOf(deep))).toEqual(['11...', '11...', '.....', '.....']);
    expect(tags(gridOf(deep))).toEqual({ '(r, c)': '0,0', '(row, col)': '0,1' });
    expect(deep.vars).toEqual([
      ['count', 1],
      ['r', 0],
      ['c', 0],
      ['row', 0],
      ['col', 1],
    ]);
    expect(deep.counter).toEqual({ label: 'cells visited', value: 4 });
    const probe = frames[5]!;
    expect(callsOf(probe).frames.at(-1)).toMatchObject({ args: '2, 0', note: 'water', state: 'active' });
    expect(states(gridOf(probe))[2]).toBe('c....');
    expect(gridOf(probe).path?.cells).toEqual(['0,0', '1,0']);
  });

  it('seals each island, then skips its cells in the scan', () => {
    const sealed = frames.filter((f) => f.keyMoment?.label === 'Island sealed');
    expect(sealed).toHaveLength(4);
    expect(sealed[0]?.narration).toBe(
      '(0, 1) to the right is already island 1: a dead end. Back to (0, 0). Island 1 is sealed: 4 cells.',
    );
    const skip = frames[16]!;
    expect(skip.step).toBe('scan');
    expect(skip.narration).toBe('(0, 1) is land already marked as island 1: it was counted. Move on.');
    expect(states(gridOf(skip))[0]).toBe('oo...');
    expect(callsOf(skip).frames).toEqual([]);
  });

  it('ends with every land cell found and returns the count; no comparison on the default approach', () => {
    const last = frames.at(-1) as Frame;
    expect(last.result).toBe(4);
    expect(last.compare).toBeUndefined();
    expect(last.counter).toEqual({ label: 'cells visited', value: 8 });
    expect(states(gridOf(last))).toEqual(['ff...', 'ff.f.', '..f..', '...ff']);
    expect(labels(gridOf(last))).toEqual(['11...', '11.2.', '..3..', '...44']);
    expect(gridOf(last).pointers).toEqual([]);
    expect(Math.max(...frames.map((f) => callsOf(f).frames.length))).toBe(5);
  });
});

describe('number-of-islands breadth-first trace (signature: ripples outward)', () => {
  const frames = bfs.trace(ex1);

  it('queues the first cell, then dequeues and enqueues ring by ring', () => {
    expect(frames.map((f) => f.step).slice(0, 11)).toEqual([
      'init',
      'scan',
      'new-island',
      'dequeue',
      'enqueue',
      'enqueue',
      'dequeue',
      'enqueue',
      'dequeue',
      'dequeue',
      'scan',
    ]);
    expect(frames[2]?.keyMoment).toEqual({ label: 'New island' });
    expect(frames[2]?.effects).toEqual([
      { kind: 'fly', from: { panel: 'grid', id: '0,0' }, to: { panel: 'queue', id: '0,0' }, label: '0,0' },
    ]);
    expect(queueOf(frames[2]).items).toEqual([{ id: '0,0', value: '0,0', state: 'new' }]);
    expect(frames[3]?.narration).toBe('Take (0, 0) from the front: ring 0, the first cell of island 1.');
    expect(frames[6]?.narration).toBe("Take (1, 0) from the front: ring 1, 1 step from island 1's first cell.");
  });

  it('shows ring indices growing outward and the wavefront waiting in the queue', () => {
    const f = frames[7]!; // (1, 1) enqueued from (1, 0)
    expect(f.narration).toBe('(1, 1) to the right is unvisited land: mark it island 1, ring 2, and queue it.');
    expect(rings(gridOf(f))).toEqual(['01...', '12...', '.....', '.....']);
    expect(states(gridOf(f))).toEqual(['rc...', 'an...', '.....', '.....']);
    expect(queueOf(f).items.map((i) => [i.id, i.state])).toEqual([
      ['0,1', 'default'],
      ['1,1', 'new'],
    ]);
    expect(f.vars).toEqual([
      ['count', 1],
      ['r', 0],
      ['c', 0],
      ['row', 1],
      ['col', 0],
      [
        'queue',
        [
          [0, 1],
          [1, 1],
        ],
      ],
    ]);
    const deq = frames[6]!;
    expect(queueOf(deq).items[0]).toMatchObject({ id: '1,0', exit: true, state: 'active' });
    expect(deq.counter.value).toBe(2);
  });

  it('seals each island when the queue empties and ends on the memory comparison (D-025)', () => {
    const sealed = frames.filter((f) => f.keyMoment?.label === 'Island sealed');
    expect(sealed).toHaveLength(4);
    expect(sealed[0]?.narration).toBe(
      "Take (1, 1) from the front: ring 2, 2 steps from island 1's first cell. The queue is empty: island 1 is sealed, 4 cells.",
    );
    const last = frames.at(-1) as Frame;
    expect(last.result).toBe(4);
    expect(last.counter).toEqual({ label: 'cells visited', value: 8 });
    expect(last.compare).toEqual({
      mine: 2,
      optimal: 5,
      mineLabel: 'Breadth-first · 2 cells queued at most',
      optimalLabel: 'Depth-first · 5 calls deep',
    });
    expect(last.keyMoment).toEqual({ label: 'Same answer, less memory' });
  });

  it('compares with the depth-first approach’s deepest stack as the trace shows it (no off-map calls)', () => {
    const maps = [ex1.grid, ['1'], ['11111', '00001', '11111', '10000', '11111'], ['111', '010', '111']];
    for (let seed = 1; seed <= 60; seed++) maps.push(problem.inputs.randomValid(seed).grid as string[]);
    for (const grid of maps) {
      const shown = Math.max(0, ...dfs.trace({ grid }).map((f) => callsOf(f).frames.length));
      expect(dfsPeakDepth(grid)).toBe(shown);
      expect(bfs.trace({ grid }).at(-1)?.compare?.optimal).toBe(shown);
    }
    // A 1 × 1 island: the stack shows one call, so the bar says 1, not 2.
    expect(dfsPeakDepth(['1'])).toBe(1);
    const snake = bfs.trace({ grid: ['11111', '00001', '11111', '10000', '11111'] }).at(-1)!;
    expect(snake.compare).toMatchObject({ mine: 1, optimal: 18 });
    const full = bfs.trace({ grid: Array.from({ length: 8 }, () => '11111111') });
    expect(full.length).toBeLessThanOrEqual(2000);
    expect(full.at(-1)?.result).toBe(1);
  });
});

describe('number-of-islands no land (EC-7)', () => {
  it('both approaches scan the sea, keep a key moment and return 0', () => {
    const d = dfs.trace({ grid: ['000', '000'] });
    expect(d.map((f) => f.step)).toEqual(['init', ...Array(6).fill('scan'), 'return']);
    expect(d.at(-1)?.keyMoment).toEqual({ label: 'No land at all' });
    expect(d.at(-1)?.narration).toBe('The scan found no land at all: return 0.');
    expect(checkTrace(d, { declaredPanels: { grid: 'grid', calls: 'calls' }, expected: 0 })).toEqual([]);
    const b = bfs.trace({ grid: ['000', '000'] });
    expect(b.at(-1)?.compare).toMatchObject({ mine: 0, optimal: 0 });
    expect(b.at(-1)?.keyMoment).toEqual({ label: 'Same answer, same memory' });
    expect(
      checkTrace(b, { declaredPanels: { grid: 'grid', queue: 'queue' }, expected: 0, requireCompare: true }),
    ).toEqual([]);
    expect(queueOf(b[0]).items).toEqual([]);
  });

  it('a 1 × 1 map of land is one island', () => {
    for (const a of [dfs, bfs]) {
      const f = a.trace({ grid: ['1'] });
      expect(f.at(-1)?.result).toBe(1);
      expect(f.filter((x) => x.keyMoment?.label === 'Island sealed')).toHaveLength(1);
    }
  });
});

describe('number-of-islands inputs (EN-21)', () => {
  const v = problem.inputs.validate;
  it('accepts the limits and rejects each broken limit with its message', () => {
    expect(v({ grid: ['1'] })).toEqual({ ok: true });
    expect(v({ grid: Array.from({ length: 8 }, () => '10101010') })).toEqual({ ok: true });
    expect(v({ grid: ['12'] })).toEqual({ ok: false, errors: { grid: MESSAGES.gridFormat } });
    expect(v({ grid: 'abc' })).toEqual({ ok: false, errors: { grid: MESSAGES.gridFormat } });
    expect(v({ grid: [[1, 0]] })).toEqual({ ok: false, errors: { grid: MESSAGES.gridFormat } });
    expect(v({ grid: [] })).toEqual({ ok: false, errors: { grid: MESSAGES.gridRows } });
    expect(v({ grid: Array.from({ length: 9 }, () => '1') })).toEqual({
      ok: false,
      errors: { grid: MESSAGES.gridRows },
    });
    expect(v({ grid: [''] })).toEqual({ ok: false, errors: { grid: MESSAGES.gridCols } });
    expect(v({ grid: ['101010101'] })).toEqual({ ok: false, errors: { grid: MESSAGES.gridCols } });
    expect(v({ grid: ['10', '1'] })).toEqual({ ok: false, errors: { grid: MESSAGES.gridShape } });
    expect(v(null)).toMatchObject({ ok: false });
    expect(problem.inputs.limits.grid).toMatchObject({ maxLength: 8 });
  });

  it('generates random maps inside the limits, deterministically, from open sea to solid land', () => {
    const shares = new Set<string>();
    for (let seed = 1; seed <= 300; seed++) {
      const input = problem.inputs.randomValid(seed);
      expect(v(input)).toEqual({ ok: true });
      const cells = (input.grid as string[]).join('');
      shares.add(cells.includes('1') ? (cells.includes('0') ? 'mixed' : 'land') : 'sea');
    }
    expect(shares).toEqual(new Set(['sea', 'land', 'mixed']));
    expect(problem.inputs.randomValid(42)).toEqual(problem.inputs.randomValid(42));
  });
});
