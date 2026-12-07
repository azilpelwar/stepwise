// @vitest-environment node
import { describe, expect, it } from 'vitest';
import '../../engine/schemas';
import '../../engine/schemas/tree';
import '../../engine/schemas/queue';
import '../../engine/schemas/calls';
import { checkSignatures, checkTrace } from '../../engine/checks';
import { assertProblemChecks } from '../../engine/testing';
import type { CallStackViewState } from '../../engine/schemas/calls';
import type { QueueViewState } from '../../engine/schemas/queue';
import { treeStateSchema, type TreeViewState } from '../../engine/schemas/tree';
import type { Frame, Scenario } from '../../engine/types';
import problem from './index';
import { MESSAGES } from './inputs';

const watchOut = 'Swap children at every node, all the way down.';
const ex1 = { root: [5, 3, 8, 1, 4, 7, 9] };
const ex1Out = [5, 8, 3, 9, 7, 4, 1];
const ex1Names = { root: ['CEO', 'Ops', 'Tech', 'Supply', 'Support', 'Web', 'Data'] };
type WithPanels = { panels: Record<string, unknown> } | undefined;
const treeOf = (f: WithPanels) => f?.panels.tree as TreeViewState;
const callsOf = (f: WithPanels) => f?.panels.calls as CallStackViewState;
const queueOf = (f: WithPanels) => f?.panels.queue as QueueViewState;
/** node value → [left value, right value] (null for none). */
const shape = (s: TreeViewState) => {
  const byId = new Map(s.nodes.map((n) => [n.id, n]));
  return Object.fromEntries(
    s.nodes.map((n) => [n.value, n.children.map((c) => (c === null ? null : (byId.get(c)?.value ?? '?')))]),
  );
};
const states = (s: TreeViewState) => Object.fromEntries(s.nodes.map((n) => [n.value, n.state]));
const tags = (s: TreeViewState) =>
  Object.fromEntries(s.pointers.map((p) => [p.name, s.nodes.find((n) => n.id === p.node)?.value]));
const approaches = Object.entries(problem.approaches).map(([key, a]) => ({ key, ...a }));
const recursive = problem.approaches['recursive-dfs']!;
const bfs = problem.approaches['bfs-queue']!;

describe('invert-binary-tree problem checks (EN-8, EN-13–EN-15, EN-20, EN-22, EN-24–EN-26)', () => {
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
    expect(recursive.counterLabel).toBe('nodes visited');
    expect(bfs.counterLabel).toBe('nodes visited');
  });
});

describe('invert-binary-tree explainer', () => {
  const scenario: Scenario = {
    icon: 'sitemap',
    title: 'Mirror an org chart',
    story: 'x',
    names: ex1Names,
    mapping: [
      ['root', 'the CEO at the top of the chart'],
      ['answer', 'the chart laid out right to left'],
    ],
    narration: { goal: 'G', answer: 'A', watchOut: 'W' },
  };
  const frames = problem.explainer({ input: ex1, expected: ex1Out, scenario, watchOut });

  it('plays Input → Goal → Answer → Watch out in 6 frames, nodes entering with names', () => {
    expect(frames.map((f) => f.chapter)).toEqual(['input', 'input', 'goal', 'answer', 'answer', 'watch-out']);
    expect(frames[0]?.enter).toBe(true);
    expect(frames[0]?.narration).toBe('root is the CEO at the top of the chart: a tree of 7 nodes on 3 levels.');
    expect(treeOf(frames[0]).nodes.map((n) => n.name)).toEqual(ex1Names.root);
    expect(shape(treeOf(frames[0]))[5]).toEqual([3, 8]);
    expect(frames[1]?.narration).toBe(
      'Each node has a left and a right child, or null. CEO (5) has Ops (3) on the left and Tech (8) on the right.',
    );
    expect(states(treeOf(frames[1]))).toMatchObject({ 3: 'compare', 8: 'compare', 5: 'default' });
  });

  it('shows the mirror axis and a ghost of the mirrored tree on the goal frame', () => {
    const goal = frames[2]!;
    const t = treeOf(goal);
    expect(goal.narration).toBe('G');
    expect(goal.goal).toBe('left ↔ right at every node');
    expect(t.axis).toBe(true);
    expect(t.ghost?.label).toBe('mirrored');
    expect(t.ghost?.nodes.every((n) => n.state === 'ghost')).toBe(true);
    const ghost = { kind: 'tree', root: t.ghost!.root, nodes: t.ghost!.nodes, pointers: [] } as TreeViewState;
    expect(shape(ghost)[5]).toEqual([8, 3]);
    expect(shape(t)[5]).toEqual([3, 8]);
  });

  it('answers with the mirrored tree and the output, then warns that every level flips', () => {
    expect(shape(treeOf(frames[3]))).toEqual({
      5: [8, 3],
      3: [4, 1],
      8: [9, 7],
      1: [null, null],
      4: [null, null],
      7: [null, null],
      9: [null, null],
    });
    expect(frames[3]?.narration).toBe(
      "Every node's children traded places: the tree now reads [5, 8, 3, 9, 7, 4, 1] level by level.",
    );
    expect(frames[4]?.output).toEqual(ex1Out);
    expect(frames[4]?.narration).toBe('A');
    const w = treeOf(frames[5]);
    expect(frames[5]?.narration).toBe('W');
    expect(shape(w)[5]).toEqual([8, 3]);
    expect(shape(w)[8]).toEqual([7, 9]);
    expect(states(w)).toEqual({
      5: 'found',
      3: 'default',
      8: 'default',
      1: 'rejected',
      4: 'rejected',
      7: 'rejected',
      9: 'rejected',
    });
    expect(frames[5]?.goal).toBe('only the top level flipped');
    expect(problem.resultDetails(ex1, ex1Out, ex1Names)).toEqual([
      'level order: [5, 8, 3, 9, 7, 4, 1]',
      'CEO → Tech, Ops',
    ]);
    expect(problem.resultDetails({ root: [] }, [], undefined)).toEqual(['root is null']);
  });

  it('reads correctly without a scenario and uses the §9 watch-out line', () => {
    const custom = problem.explainer({ input: { root: [2, 1, 3] }, expected: [2, 3, 1], scenario: null, watchOut });
    expect(custom[0]?.narration).toBe('root is the top of a binary tree of 3 nodes on 2 levels.');
    expect(custom[1]?.narration).toBe(
      'Each node has a left and a right child, or null. node 2 has node 1 on the left and node 3 on the right.',
    );
    expect(custom.at(-1)?.narration).toBe("Every level flips, not just the root's children.");
  });

  it('every tree panel it draws is schema-valid, also for 0, 1 and 15 nodes and one-sided trees', () => {
    const full = [50, 25, 75, 12, 37, 62, 87, 6, 18, 31, 43, 56, 68, 81, 93];
    for (const root of [[], [9], full, [1, null, 2, null, 3], [6, 2, null, 1, 4]]) {
      const f = problem.explainer({ input: { root }, expected: problem.reference({ root }), scenario: null, watchOut });
      expect(f.length).toBe(6);
      for (const frame of f) expect(treeStateSchema.safeParse(frame.panels.tree).success).toBe(true);
    }
  });
});

describe('invert-binary-tree recursive trace (signature: mirror from the bottom up)', () => {
  const frames = recursive.trace(ex1, { names: ex1Names });

  it('descends left first, returns null for missing children, and swaps on the way back', () => {
    expect(frames.map((f) => f.step)).toEqual([
      'init',
      'call', // Ops (3)
      'call',
      'null',
      'null',
      'swap',
      'return-up', // Supply (1)
      'call',
      'null',
      'null',
      'swap',
      'return-up', // Support (4)
      'swap',
      'return-up', // Ops
      'call', // Tech (8)
      'call',
      'null',
      'null',
      'swap',
      'return-up', // Web (7)
      'call',
      'null',
      'null',
      'swap',
      'return-up', // Data (9)
      'swap',
      'return-up', // Tech
      'swap', // root
      'return',
    ]);
    expect(frames[0]?.narration).toBe(
      'Call invertTree on the root, CEO (5). Each call mirrors the subtree under its node.',
    );
    expect(frames[1]?.narration).toBe('CEO (5) first mirrors its left subtree: call invertTree on Ops (3).');
    expect(callsOf(frames[3]).frames.map((f) => f.args)).toEqual(['5', '3', '1', 'null']);
    expect(callsOf(frames[3]).frames.at(-1)).toMatchObject({ returns: 'null', state: 'active' });
    expect(frames[3]?.narration).toBe('Supply (1) has no left child: invertTree(null) returns null at once.');
  });

  it('marks the open path, the current node and the mirrored part', () => {
    const t = treeOf(frames[2]);
    expect(tags(t)).toEqual({ root: 1 });
    expect(states(t)).toMatchObject({ 5: 'range', 3: 'range', 1: 'active', 8: 'default' });
    const opsSwap = frames[12]!;
    expect(opsSwap.step).toBe('swap');
    expect(states(treeOf(opsSwap))).toMatchObject({ 3: 'active', 1: 'done', 4: 'done', 5: 'range', 8: 'default' });
    expect(shape(treeOf(opsSwap))[3]).toEqual([4, 1]);
    expect(opsSwap.keyMoment).toEqual({ label: 'First swap' });
    expect(opsSwap.narration).toBe(
      'Both subtrees of Ops (3) are mirrored. Swap them: Supply (1) goes right, Support (4) goes left.',
    );
    expect(opsSwap.vars).toEqual([
      ['root', 3],
      ['left', 1],
      ['right', 4],
    ]);
    expect(frames[5]?.narration).toBe('Supply (1) is a leaf: swapping two empty children changes nothing.');
    expect(frames[5]?.keyMoment).toBeUndefined();
  });

  it('shows the return value one step before the pop', () => {
    const up = frames[13]!;
    expect(up.step).toBe('return-up');
    expect(callsOf(up).frames.at(-1)).toMatchObject({ args: '3', returns: '3', note: 'Ops' });
    expect(callsOf(frames[14]).frames.map((f) => f.args)).toEqual(['5', '8']);
    expect(up.narration).toBe('The subtree under Ops (3) is mirrored: return Ops (3) to its parent, CEO (5).');
  });

  it('ends on the root swap and returns the mirrored tree', () => {
    const rootSwap = frames.at(-2) as Frame;
    expect(rootSwap.keyMoment).toEqual({ label: 'Root swapped' });
    expect(shape(treeOf(rootSwap))[5]).toEqual([8, 3]);
    const last = frames.at(-1) as Frame;
    expect(last.result).toEqual(ex1Out);
    expect(last.counter).toEqual({ label: 'nodes visited', value: 7 });
    expect(last.compare).toBeUndefined();
    expect(Object.values(states(treeOf(last)))).toEqual(Array(7).fill('found'));
    expect(last.vars).toEqual([
      ['root', 5],
      ['left', 3],
      ['right', 8],
    ]);
    expect(Math.max(...frames.map((f) => callsOf(f).frames.length))).toBe(4);
  });

  it('a one-sided chain swaps sides at every level', () => {
    const chain = recursive.trace({ root: [1, null, 2, null, 3] });
    expect(chain.at(-1)?.result).toEqual([1, 2, null, 3]);
    expect(chain.filter((f) => f.keyMoment).map((f) => f.keyMoment?.label)).toEqual(['First swap', 'Root swapped']);
  });
});

describe('invert-binary-tree BFS trace (signature: mirror level by level, top down)', () => {
  const frames = bfs.trace(ex1, { names: ex1Names });

  it('dequeues, swaps at once, then enqueues the children (new left first)', () => {
    expect(frames.map((f) => f.step)).toEqual([
      'init',
      'dequeue',
      'swap',
      'enqueue',
      'enqueue', // CEO
      'dequeue',
      'swap',
      'enqueue',
      'enqueue', // Tech
      'dequeue',
      'swap',
      'enqueue',
      'enqueue', // Ops
      'dequeue',
      'swap',
      'dequeue',
      'swap',
      'dequeue',
      'swap',
      'dequeue',
      'swap', // leaves
      'return',
    ]);
    expect(queueOf(frames[0]).items.map((i) => i.value)).toEqual([5]);
    expect(frames[2]?.keyMoment).toEqual({ label: 'Root swapped' });
    expect(frames[2]?.narration).toBe(
      "Swap CEO (5)'s children now: Ops (3) goes right, Tech (8) goes left. Their own children swap later.",
    );
    expect(queueOf(frames[4]).items.map((i) => i.value)).toEqual([8, 3]);
  });

  it('flies each child from the tree into the back of the queue', () => {
    const enq = frames[3]!;
    expect(enq.effects).toEqual([
      { kind: 'fly', from: { panel: 'tree', id: 't2' }, to: { panel: 'queue', id: 't2' }, label: '8' },
    ]);
    expect(queueOf(enq).items.at(-1)).toMatchObject({ id: 't2', state: 'new', name: 'Tech' });
    expect(states(treeOf(enq))).toMatchObject({ 8: 'new', 5: 'active' });
    expect(enq.narration).toBe('Queue Tech (8), now on the left, so its own children get swapped on a later turn.');
  });

  it('a dequeued node leaves the front; the level band shows progress', () => {
    const deq = frames[5]!;
    expect(queueOf(deq).items[0]).toMatchObject({ id: 't2', exit: true });
    expect(tags(treeOf(deq))).toEqual({ node: 8 });
    expect(treeOf(deq).levels).toEqual([
      { depth: 0, state: 'done' },
      { depth: 1, label: 'level 1', state: 'range' },
    ]);
    expect(deq.vars).toEqual([
      ['node', 8],
      ['queue', [3]],
    ]);
    expect(deq.counter.value).toBe(2);
  });

  it('marks the last level and ends on the memory comparison (D-025)', () => {
    expect(frames.at(-2)?.keyMoment).toEqual({ label: 'Last level done' });
    const last = frames.at(-1) as Frame;
    expect(last.result).toEqual(ex1Out);
    expect(last.counter).toEqual({ label: 'nodes visited', value: 7 });
    expect(last.compare).toEqual({
      mine: 4,
      optimal: 4,
      mineLabel: 'Queue · 4 nodes at most',
      optimalLabel: 'Recursive · 4 calls deep',
    });
    expect(last.keyMoment).toEqual({ label: 'Same answer, same memory' });
  });

  it('the recursive depth it compares with is the recursive trace’s real peak stack', () => {
    for (const root of [
      [1, null, 2, null, 3],
      [42],
      [50, 25, 75, 12, 37, 62, 87, 6, 18, 31, 43, 56, 68, 81, 93],
      [6, 2, null, 1, 4],
    ]) {
      const peak = Math.max(...recursive.trace({ root }).map((f) => callsOf(f).frames.length));
      expect(bfs.trace({ root }).at(-1)?.compare?.optimal).toBe(peak);
    }
    const wide = bfs.trace({ root: [50, 25, 75, 12, 37, 62, 87, 6, 18, 31, 43, 56, 68, 81, 93] }).at(-1)!;
    expect(wide.keyMoment).toEqual({ label: 'Same answer, more memory' });
    expect(wide.compare).toMatchObject({ mine: 8, optimal: 5 });
    expect(bfs.trace({ root: [1, null, 2, null, 3] }).at(-1)?.keyMoment).toEqual({ label: 'Same answer, less memory' });
  });
});

describe('invert-binary-tree empty input (EC-7)', () => {
  it('both approaches give a short valid trace that returns the empty tree', () => {
    const rec = recursive.trace({ root: [] });
    expect(rec.map((f) => f.step)).toEqual(['init', 'null', 'return']);
    expect(rec[1]?.keyMoment).toEqual({ label: 'Nothing to mirror' });
    expect(callsOf(rec[1]).frames[0]).toMatchObject({ args: 'null', returns: 'null' });
    expect(checkTrace(rec, { declaredPanels: { tree: 'tree', calls: 'calls' }, expected: [] })).toEqual([]);
    const q = bfs.trace({ root: [] });
    expect(q.map((f) => f.step)).toEqual(['init', 'return']);
    expect(q[0]?.narration).toBe('root is null: there is no tree to mirror, so no queue is needed.');
    expect(q.at(-1)?.compare).toMatchObject({ mine: 0, optimal: 1 });
    expect(
      checkTrace(q, { declaredPanels: { tree: 'tree', queue: 'queue' }, expected: [], requireCompare: true }),
    ).toEqual([]);
    expect(treeOf(q[0]).root).toBeNull();
  });

  it('the empty tree is valid custom input', () => {
    expect(problem.inputs.validate({ root: [] })).toEqual({ ok: true });
  });
});

describe('invert-binary-tree inputs (EN-21)', () => {
  const v = problem.inputs.validate;
  it('accepts the limits and rejects each broken limit with its message', () => {
    expect(v({ root: [0, 99, 50, null, 4] })).toEqual({ ok: true });
    expect(v({ root: [1, null, 2, null, null] })).toEqual({ ok: true });
    expect(v({ root: Array.from({ length: 15 }, (_, k) => k) })).toEqual({ ok: true });
    expect(v({ root: [1, 2.5] })).toEqual({ ok: false, errors: { root: MESSAGES.rootFormat } });
    expect(v({ root: 'abc' })).toEqual({ ok: false, errors: { root: MESSAGES.rootFormat } });
    expect(v({ root: [null, 1] })).toEqual({ ok: false, errors: { root: MESSAGES.rootFormat } });
    expect(v({ root: Array.from({ length: 16 }, (_, k) => k) })).toEqual({
      ok: false,
      errors: { root: MESSAGES.rootSize },
    });
    expect(v({ root: [100] })).toEqual({ ok: false, errors: { root: MESSAGES.rootRange } });
    expect(v({ root: [5, -1] })).toEqual({ ok: false, errors: { root: MESSAGES.rootRange } });
    expect(v({ root: [1, null, null, 2] })).toEqual({ ok: false, errors: { root: MESSAGES.rootShape } });
    expect(v(null)).toMatchObject({ ok: false });
  });

  it('generates random inputs inside the limits, deterministically, from empty to 15 nodes', () => {
    const sizes = new Set<number>();
    for (let seed = 1; seed <= 300; seed++) {
      const input = problem.inputs.randomValid(seed);
      expect(v(input)).toEqual({ ok: true });
      sizes.add((input.root as Array<number | null>).filter((x) => x !== null).length);
    }
    expect(sizes.has(0)).toBe(true);
    expect(sizes.has(15)).toBe(true);
    expect(problem.inputs.randomValid(42)).toEqual(problem.inputs.randomValid(42));
  });
});
