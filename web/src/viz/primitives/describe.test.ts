import { describe, expect, it } from 'vitest';
import { describeFrame, registerPanelDescriber } from './describe';

describe('describeFrame (NFR-2) for every panel kind', () => {
  it('describes a string with its pointers, leaving out exiting cells', () => {
    const s = {
      kind: 'string',
      cells: [
        { value: '(', state: 'default' },
        { value: ')', state: 'default', exit: true },
        { value: ']', state: 'active' },
      ],
      pointers: [{ name: 'i', index: 2 }],
      ranges: [],
      arcs: [],
    };
    expect(describeFrame('Read ].', { s })).toBe('Read ]. s = "(]", i = 2.');
  });

  it('describes a stack bottom to top, or empty', () => {
    const items = [
      { id: '0', value: '(', state: 'default' },
      { id: '1', value: '[', state: 'active' },
      { id: '2', value: '{', state: 'default', exit: true },
    ];
    expect(describeFrame('Push.', { stack: { kind: 'stack', items } })).toBe('Push. stack: (, [ (top).');
    expect(describeFrame('Start.', { stack: { kind: 'stack', items: [] } })).toBe('Start. stack: empty.');
  });

  it('describes a series with pointers, reference lines and brackets', () => {
    const prices = {
      kind: 'series',
      points: [5, 2, 9].map((value) => ({ value, state: 'default' })),
      pointers: [{ name: 'day', index: 2 }],
      lines: [{ id: 'min', value: 2, label: 'min so far', kind: 'reference' }],
      brackets: [{ from: 1, to: 2, label: '+7', state: 'found' }],
    };
    expect(describeFrame('Profit.', { prices })).toBe(
      'Profit. prices = [5, 2, 9], day = 2, min so far = 2, +7 from 1 to 2.',
    );
  });

  it('describes a list and a call stack', () => {
    const list = {
      kind: 'list',
      nodes: [
        { id: 'a', value: 1, state: 'default', next: 'b' },
        { id: 'b', value: 2, state: 'default', next: null },
      ],
      pointers: [{ name: 'curr', index: 0 }],
      ranges: [],
    };
    const calls = { kind: 'calls', frames: [{ id: 'f1', fn: 'reverseList', args: '1', state: 'active' }] };
    expect(describeFrame('Walk.', { list, calls })).toBe(
      'Walk. list: 1 → 2, 2 → null, curr = 1, calls: reverseList(1) (top).',
    );
  });

  it('describes a staircase or 1-D table with unfilled cells as _, and a 2-D table by rows', () => {
    const cells = [1, 1, null].map((value) => ({ value, state: 'default' }));
    const stairs = {
      kind: 'dp',
      mode: 'stairs',
      rows: [{ cells }],
      arrows: [],
      paths: [{ cells: ['0,0'], state: 'found', label: '1 + 1' }],
      tags: [{ name: 'i', col: 2 }],
    };
    expect(describeFrame('Fill.', { stairs })).toBe('Fill. stairs = [1, 1, _], i = 2, 1 + 1.');
    const table = {
      kind: 'dp',
      mode: 'table',
      rows: [{ label: 'a', cells }, { cells }],
      arrows: [],
      paths: [],
      tags: [],
    };
    expect(describeFrame('', { table })).toBe('table: a [1, 1, _]; row 1 [1, 1, _].');
  });

  it('describes a recursion tree by its visible calls', () => {
    const calls = {
      kind: 'rtree',
      fn: 'climb',
      nodes: [
        { id: 'r', parent: null, label: '3', state: 'active' },
        { id: 'a', parent: 'r', label: '2', value: 2, state: 'done', memo: true },
        { id: 'b', parent: 'r', label: '1', state: 'default', hidden: true },
      ],
    };
    expect(describeFrame('Call.', { calls })).toBe('Call. calls: 2 calls, 1 returned, 1 from memo, at climb(3).');
    expect(describeFrame('Start.', { calls: { kind: 'rtree', fn: 'climb', nodes: [] } })).toBe(
      'Start. calls: no calls yet.',
    );
  });

  it('tree: level order and pointers; empty tree', () => {
    const tree = {
      kind: 'tree',
      root: 'n0',
      nodes: [
        { id: 'n0', value: 5, state: 'default', children: ['n1', 'n2'] },
        { id: 'n1', value: 8, state: 'default', children: [] },
        { id: 'n2', value: 3, state: 'active', children: [null, 'n3'] },
        { id: 'n3', value: 1, state: 'default', children: [] },
      ],
      pointers: [{ name: 'root', node: 'n2' }],
    };
    expect(describeFrame('Swap.', { tree })).toBe('Swap. tree = [5, 8, 3, null, null, null, 1], root = 3.');
    expect(describeFrame('Empty.', { tree: { kind: 'tree', root: null, nodes: [], pointers: [] } })).toBe(
      'Empty. tree: empty.',
    );
  });

  it('queue: front first; empty', () => {
    const queue = {
      kind: 'queue',
      items: [
        { id: 'a', value: 3, state: 'default' },
        { id: 'b', value: 8, state: 'default' },
      ],
    };
    expect(describeFrame('Next.', { queue })).toBe('Next. queue: 3, 8 (front first).');
    expect(describeFrame('Done.', { queue: { kind: 'queue', items: [] } })).toBe('Done. queue: empty.');
  });

  it('timeline: intervals in lane order, merged output and the sweep', () => {
    const timeline = {
      kind: 'timeline',
      axis: { min: 0, max: 10 },
      bars: [
        { id: 'b1', start: 4, end: 7, state: 'default', lane: 1 },
        { id: 'b0', start: 1, end: 3, state: 'done', lane: 0 },
      ],
      output: [{ id: 'o0', start: 1, end: 3, state: 'found' }],
      sweep: { at: 4 },
    };
    expect(describeFrame('Gap.', { timeline })).toBe('Gap. timeline: [1, 3], [4, 7], merged: [1, 3], sweep at 4.');
  });

  it('heap: items root first with their priority, size limit and the evicted item', () => {
    const heap = {
      kind: 'heap',
      items: [
        { id: '1', value: 1, sub: '×2', state: 'default' },
        { id: '4', value: 4, sub: '×3', state: 'default' },
      ],
      limit: 2,
      evicted: { id: '2', value: 2, sub: '×1' },
    };
    expect(describeFrame('Pop.', { heap })).toBe(
      'Pop. heap: 1 (×2), 4 (×3) (root first), size 2 of at most 2, evicted 2 (×1).',
    );
    expect(describeFrame('Start.', { heap: { kind: 'heap', items: [] } })).toBe('Start. heap: empty.');
  });

  it('bucket: non-empty bins with their items, and the pointer bin', () => {
    const buckets = {
      kind: 'bucket',
      bins: [
        {
          id: '1',
          label: '×1',
          state: 'default',
          items: [
            { id: '2', value: 2, state: 'default' },
            { id: '3', value: 3, state: 'default' },
          ],
        },
        { id: '2', label: '×2', state: 'default', items: [] },
        { id: '3', label: '×3', state: 'range', items: [{ id: '4', value: 4, state: 'default' }] },
      ],
      pointers: [{ name: 'freq', index: 2 }],
    };
    expect(describeFrame('Read.', { buckets })).toBe('Read. buckets: ×1 [2, 3]; ×3 [4], freq at ×3.');
    expect(describeFrame('Start.', { buckets: { kind: 'bucket', bins: [], pointers: [] } })).toBe(
      'Start. buckets: all empty.',
    );
  });

  it('uses a registered describer for a problem-scoped kind, and skips unknown kinds', () => {
    registerPanelDescriber('test-kind', (id) => [`${id} described`]);
    expect(describeFrame('Hi.', { p: { kind: 'test-kind' }, q: { kind: 'no-such-kind' } })).toBe('Hi. p described.');
  });
});
