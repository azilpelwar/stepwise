import { describe, expect, it } from 'vitest';
import { describeFrame } from './describe';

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
    expect(describeFrame('Profit.', { prices })).toBe('Profit. prices = [5, 2, 9], day = 2, min so far = 2, +7 from 1 to 2.');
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
    expect(describeFrame('Walk.', { list, calls })).toBe('Walk. list: 1 → 2, 2 → null, curr = 1, calls: reverseList(1) (top).');
  });

  it('describes a staircase or 1-D table with unfilled cells as _, and a 2-D table by rows', () => {
    const cells = [1, 1, null].map((value) => ({ value, state: 'default' }));
    const stairs = { kind: 'dp', mode: 'stairs', rows: [{ cells }], arrows: [], paths: [{ cells: ['0,0'], state: 'found', label: '1 + 1' }], tags: [{ name: 'i', col: 2 }] };
    expect(describeFrame('Fill.', { stairs })).toBe('Fill. stairs = [1, 1, _], i = 2, 1 + 1.');
    const table = { kind: 'dp', mode: 'table', rows: [{ label: 'a', cells }, { cells }], arrows: [], paths: [], tags: [] };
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
    expect(describeFrame('Start.', { calls: { kind: 'rtree', fn: 'climb', nodes: [] } })).toBe('Start. calls: no calls yet.');
  });
});
