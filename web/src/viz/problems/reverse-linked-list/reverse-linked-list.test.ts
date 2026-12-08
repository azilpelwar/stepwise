// @vitest-environment node
import { describe, expect, it } from 'vitest';
import '../../engine/schemas';
import '../../engine/schemas/list';
import '../../engine/schemas/calls';
import { checkSignatures, checkTrace } from '../../engine/checks';
import { assertProblemChecks } from '../../engine/testing';
import type { CallStackViewState } from '../../engine/schemas/calls';
import { listStateSchema, type LinkedListViewState } from '../../engine/schemas/list';
import type { Frame, Scenario } from '../../engine/types';
import problem from './index';
import { MESSAGES } from './inputs';

const watchOut = 'If you flip an arrow before saving the next node, the rest of the list is lost.';
const ex1 = { head: [14, 27, 31, 48] };
const ex1Names = { head: ['Typed', 'Bolded', 'Moved', 'Deleted'] };
const listOf = (f: { panels: Record<string, unknown> } | undefined) => f?.panels.list as LinkedListViewState;
const callsOf = (f: { panels: Record<string, unknown> } | undefined) => f?.panels.calls as CallStackViewState;
/** node position → position it points to (null for null). */
const arrows = (s: LinkedListViewState) => s.nodes.map((n) => (n.next === null ? null : Number(n.next.slice(1))));
const tags = (s: LinkedListViewState) => Object.fromEntries(s.pointers.map((p) => [p.name, p.index]));
const approaches = Object.entries(problem.approaches).map(([key, a]) => ({ key, ...a }));
const iterative = problem.approaches.iterative!;
const recursive = problem.approaches.recursive!;

describe('reverse-linked-list problem checks (EN-8, EN-13–EN-15, EN-20, EN-22, EN-24–EN-26)', () => {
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

  it('declares two different signatures (VS-41)', () => {
    expect(checkSignatures(approaches)).toEqual([]);
  });
});

describe('reverse-linked-list explainer', () => {
  const scenario: Scenario = {
    icon: 'history',
    title: 'Replay edits newest first',
    story: 'x',
    names: ex1Names,
    mapping: [
      ['head', 'edits, oldest first'],
      ['answer', 'the undo order, newest first'],
    ],
    narration: { goal: 'G', answer: 'A', watchOut: 'W' },
  };
  const frames = problem.explainer({ input: ex1, expected: [48, 31, 27, 14], scenario, watchOut });

  it('plays Input → Goal → Answer → Watch out in 6 frames, nodes entering with names', () => {
    expect(frames.map((f) => f.chapter)).toEqual(['input', 'input', 'goal', 'answer', 'answer', 'watch-out']);
    expect(frames[0]?.enter).toBe(true);
    expect(frames[0]?.narration).toBe('head starts a list of edits, oldest first: 4 nodes, each pointing to the next.');
    expect(listOf(frames[0]).nodes.map((n) => n.name)).toEqual(ex1Names.head);
    expect(arrows(listOf(frames[0]))).toEqual([1, 2, 3, null]);
    expect(frames[1]?.narration).toBe('The last node, Deleted (48), points to null: that marks the end.');
  });

  it('previews the reversed arrows as ghosts on the goal frame', () => {
    const goal = frames[2]!;
    expect(goal.narration).toBe('G');
    expect(goal.goal).toBe('48 → 31 → 27 → 14 → null');
    expect(listOf(goal).preview).toEqual([
      { from: 'n0', to: null },
      { from: 'n1', to: 'n0' },
      { from: 'n2', to: 'n1' },
      { from: 'n3', to: 'n2' },
    ]);
    expect(arrows(listOf(goal))).toEqual([1, 2, 3, null]);
  });

  it('answers with the reversed list and the output, then warns to return the old last node', () => {
    expect(arrows(listOf(frames[3]))).toEqual([null, 0, 1, 2]);
    expect(tags(listOf(frames[3]))).toEqual({ head: 3 });
    expect(frames[4]?.output).toEqual([48, 31, 27, 14]);
    expect(frames[4]?.narration).toBe('A');
    const w = listOf(frames[5]);
    expect(frames[5]?.narration).toBe('W');
    expect(tags(w)).toEqual({ 'new head': 3, 'old head': 0 });
    expect(w.nodes.map((n) => n.state)).toEqual(['rejected', 'default', 'default', 'found']);
    expect(problem.resultDetails(ex1, [48, 31, 27, 14], ex1Names)).toEqual([
      '48 → 31 → 27 → 14 → null',
      'Deleted → Moved → Bolded → Typed',
    ]);
  });

  it('reads correctly without a scenario and uses the §9 watch-out line', () => {
    const custom = problem.explainer({ input: { head: [5, 6] }, expected: [6, 5], scenario: null, watchOut });
    expect(custom[0]?.narration).toBe('head is the first of 2 nodes. Each node points to the next one.');
    expect(custom[3]?.narration).toBe('Now node 6 comes first and node 5 points to null.');
    expect(custom.at(-1)?.narration).toBe('Return the new head: the old last node.');
  });

  it('every list panel it draws is schema-valid, also for 0 and 1 nodes', () => {
    for (const head of [[], [9], [1, 2, 3, 4, 5, 6, 7, 8]]) {
      const f = problem.explainer({ input: { head }, expected: [...head].reverse(), scenario: null, watchOut });
      expect(f.length).toBe(6);
      for (const frame of f) expect(listStateSchema.safeParse(frame.panels.list).success).toBe(true);
    }
  });
});

describe('reverse-linked-list iterative trace (signature: flip one arrow, walk on)', () => {
  const frames = iterative.trace(ex1, { names: ex1Names });

  it('saves next, flips, then advances for every node', () => {
    expect(frames.map((f) => f.step)).toEqual([
      'init',
      ...Array.from({ length: 4 }, () => ['save-next', 'flip', 'advance']).flat(),
      'return',
    ]);
    expect(tags(listOf(frames[0]))).toEqual({ prev: -1, curr: 0 });
    expect(frames[0]?.narration).toBe('Start with prev = null and curr = head, Typed (14). Nothing is reversed yet.');
    expect(frames[1]?.narration).toBe('Save next = Bolded (27) first, so the rest of the list stays reachable.');
    expect(tags(listOf(frames[1]))).toEqual({ prev: -1, curr: 0, next: 1 });
  });

  it('redraws exactly one arrow backward per flip and grows the "reversed" band', () => {
    const flips = frames.filter((f) => f.step === 'flip');
    expect(flips.map((f) => arrows(listOf(f)))).toEqual([
      [null, 2, 3, null],
      [null, 0, 3, null],
      [null, 0, 1, null],
      [null, 0, 1, 2],
    ]);
    expect(flips.map((f) => listOf(f).ranges)).toEqual(
      [0, 1, 2, 3].map((to) => [{ from: 0, to, label: 'reversed', state: 'range' }]),
    );
    expect(flips[0]?.keyMoment).toEqual({ label: 'First arrow flipped' });
    expect(listOf(flips[0]).nodes[0]?.nullAt).toBe('start');
    expect(flips[1]?.narration).toBe('Point Bolded (27) back at prev, Typed (14). The rest is safe in next.');
    expect(flips.map((f) => f.counter.value)).toEqual([1, 2, 3, 4]);
  });

  it('ends on the new head with curr and next past the end', () => {
    const last = frames.at(-1) as Frame;
    expect(last.keyMoment).toEqual({ label: 'New head' });
    expect(last.result).toEqual([48, 31, 27, 14]);
    expect(tags(listOf(last))).toEqual({ prev: 3, curr: 4, next: 4 });
    expect(last.counter).toEqual({ label: 'arrows flipped', value: 4 });
    expect(last.narration).toBe('curr is null: 4 arrows flipped. Return prev, Deleted (48), the new head.');
    expect(last.compare).toBeUndefined();
  });

  it('a one-node list flips its arrow from the end null to the start null', () => {
    const one = iterative.trace({ head: [7] });
    expect(one.map((f) => f.step)).toEqual(['init', 'save-next', 'flip', 'advance', 'return']);
    expect(listOf(one[1]).nodes[0]).toMatchObject({ next: null });
    expect(listOf(one[1]).nodes[0]?.nullAt).toBeUndefined();
    expect(listOf(one[2]).nodes[0]?.nullAt).toBe('start');
  });
});

describe('reverse-linked-list recursive trace (signature: dive to the end, flip on the way back)', () => {
  const frames = recursive.trace(ex1, { names: ex1Names });

  it('pushes a call per node down to the tail, then flips and returns on the way back', () => {
    expect(frames.map((f) => f.step)).toEqual([
      'init',
      'call',
      'call',
      'call',
      'base',
      'flip',
      'return-up',
      'flip',
      'return-up',
      'flip',
      'return',
    ]);
    expect(callsOf(frames[3]).frames.map((f) => f.args)).toEqual(['14', '27', '31', '48']);
    expect(frames[3]?.counter).toEqual({ label: 'calls', value: 4 });
    expect(frames[1]?.narration).toBe('Typed (14) has a next node, so first reverse the rest, starting at Bolded (27).');
  });

  it('shows the return value one step before the pop', () => {
    const base = frames[4]!;
    expect(base.keyMoment).toEqual({ label: 'Reached the tail' });
    const top = callsOf(base).frames.at(-1);
    expect(top).toMatchObject({ args: '48', returns: '48', state: 'active', note: 'Deleted' });
    expect(callsOf(frames[5]).frames).toHaveLength(3);
    expect(callsOf(frames[5]).frames.some((f) => f.returns !== undefined)).toBe(false);
    expect(callsOf(frames[6]).frames.at(-1)).toMatchObject({ args: '31', returns: '48' });
    expect(callsOf(frames[7]).frames).toHaveLength(2);
  });

  it('each flip points the next node back and cuts the old arrow', () => {
    const flips = frames.filter((f) => f.step === 'flip');
    expect(flips.map((f) => arrows(listOf(f)))).toEqual([
      [1, 2, null, 2],
      [1, null, 1, 2],
      [null, 0, 1, 2],
    ]);
    expect(flips[0]?.keyMoment).toEqual({ label: 'Unwinding' });
    expect(flips[0]?.narration).toBe(
      "Back in reverseList(31): point Deleted (48) back at Moved (31), then cut Moved (31)'s old arrow.",
    );
    expect(tags(listOf(flips[0]))).toEqual({ head: 2, newHead: 3 });
  });

  it('ends on "Same answer, more work" comparing call depth (D-025)', () => {
    const last = frames.at(-1) as Frame;
    expect(last.keyMoment).toEqual({ label: 'Same answer, more work' });
    expect(last.compare).toEqual({
      mine: 4,
      optimal: 1,
      mineLabel: 'Recursive · 4 calls deep',
      optimalLabel: 'Iterative · 1 call deep',
    });
    expect(last.result).toEqual([48, 31, 27, 14]);
    expect(last.counter.value).toBe(4);
    expect(callsOf(last).frames).toEqual([
      { id: 'c0', fn: 'reverseList', args: '14', state: 'active', note: 'Typed', returns: '48' },
    ]);
  });

  it('a one-node list is one call deep', () => {
    const one = recursive.trace({ head: [5] });
    expect(one.map((f) => f.step)).toEqual(['init', 'base', 'return']);
    expect(one.at(-1)?.compare).toMatchObject({ mineLabel: 'Recursive · 1 call deep' });
  });
});

describe('reverse-linked-list empty input (EC-7)', () => {
  it('both approaches give a short valid trace: init, checks, return null', () => {
    const declared = { iterative: { list: 'list' }, recursive: { list: 'list', calls: 'calls' } };
    const iter = iterative.trace({ head: [] });
    expect(iter.map((f) => f.step)).toEqual(['init', 'return']);
    expect(iter.at(-1)?.narration).toBe('curr is null, so the loop never runs. Return prev, which is null.');
    expect(checkTrace(iter, { declaredPanels: declared.iterative, expected: [] })).toEqual([]);
    const rec = recursive.trace({ head: [] });
    expect(rec.map((f) => f.step)).toEqual(['init', 'base', 'return']);
    expect(callsOf(rec[1]).frames[0]).toMatchObject({ args: 'null', returns: 'null' });
    expect(checkTrace(rec, { declaredPanels: declared.recursive, expected: [], requireCompare: true })).toEqual([]);
    expect(listOf(rec[0]).pointers).toEqual([{ name: 'head', index: 0, primary: true }]);
  });

  it('the empty list is valid custom input', () => {
    expect(problem.inputs.validate({ head: [] })).toEqual({ ok: true });
  });
});

describe('reverse-linked-list inputs (EN-21)', () => {
  const v = problem.inputs.validate;
  it('accepts the limits and rejects each broken limit with its message', () => {
    expect(v({ head: [0, 99, 50, 1, 2, 3, 4, 5] })).toEqual({ ok: true });
    expect(v({ head: [1, 2.5] })).toEqual({ ok: false, errors: { head: MESSAGES.headFormat } });
    expect(v({ head: 'abc' })).toEqual({ ok: false, errors: { head: MESSAGES.headFormat } });
    expect(v({ head: Array.from({ length: 9 }, (_, k) => k) })).toEqual({
      ok: false,
      errors: { head: MESSAGES.headLength },
    });
    expect(v({ head: [100] })).toEqual({ ok: false, errors: { head: MESSAGES.headRange } });
    expect(v({ head: [-1] })).toEqual({ ok: false, errors: { head: MESSAGES.headRange } });
    expect(v(null)).toMatchObject({ ok: false });
  });

  it('generates random inputs inside the limits, deterministically, including empty and full lists', () => {
    const lengths = new Set<number>();
    for (let seed = 1; seed <= 300; seed++) {
      const input = problem.inputs.randomValid(seed);
      expect(v(input)).toEqual({ ok: true });
      lengths.add((input.head as number[]).length);
    }
    expect(lengths.has(0)).toBe(true);
    expect(lengths.has(8)).toBe(true);
    expect(problem.inputs.randomValid(42)).toEqual(problem.inputs.randomValid(42));
  });
});
