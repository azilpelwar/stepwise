// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { MISS_ID } from './hashmap';
import { pairTotal } from './pairgrid';
import { isExplainerKind, panelElementIds, registeredPanelKinds, validatePanel } from './registry';
import './index';

const array = (over: Record<string, unknown> = {}) => ({
  kind: 'array',
  cells: [
    { value: 3, state: 'default', name: 'Pens' },
    { value: 8, state: 'found', name: 'Notebook' },
    { value: 11, state: 'done' },
    { value: 5, state: 'active' },
  ],
  pointers: [{ name: 'i', index: 3, primary: true }],
  ranges: [],
  arcs: [],
  ...over,
});

describe('schemas/index registers the core kinds', () => {
  it('array, hashmap, pairgrid; only array may appear in the explainer', () => {
    expect(registeredPanelKinds()).toEqual(expect.arrayContaining(['array', 'hashmap', 'pairgrid']));
    expect(isExplainerKind('array')).toBe(true);
    expect(isExplainerKind('hashmap')).toBe(false);
    expect(isExplainerKind('pairgrid')).toBe(false);
  });
});

describe('array schema (§7.2, EN-11)', () => {
  it('accepts a full state with ranges, arcs (incl. a self-loop) and folds', () => {
    const v = validatePanel(
      array({
        ranges: [{ from: 0, to: 2, state: 'range', label: 'sorted' }],
        arcs: [
          { from: 1, to: 3, label: '8 + 5 = 13', state: 'found' },
          { from: 2, to: 2, label: 'same position', state: 'rejected' },
        ],
        folds: [{ from: 0, to: 1 }],
      }),
    );
    expect(v).toEqual({ ok: true, kind: 'array' });
  });

  it('accepts pointers at −1 and length, rejects −2 and length + 1', () => {
    expect(
      validatePanel(
        array({
          pointers: [
            { name: 'lo', index: -1 },
            { name: 'hi', index: 4 },
          ],
        }),
      ).ok,
    ).toBe(true);
    expect(validatePanel(array({ pointers: [{ name: 'lo', index: -2 }] })).ok).toBe(false);
    expect(validatePanel(array({ pointers: [{ name: 'hi', index: 5 }] })).ok).toBe(false);
  });

  it('rejects arcs, ranges and folds outside the cells, and missing required lists', () => {
    expect(validatePanel(array({ arcs: [{ from: 0, to: 4, label: 'x', state: 'found' }] })).ok).toBe(false);
    expect(validatePanel(array({ ranges: [{ from: -1, to: 1, state: 'range' }] })).ok).toBe(false);
    expect(validatePanel(array({ folds: [{ from: 0, to: 9 }] })).ok).toBe(false);
    const { arcs: _arcs, ...noArcs } = array();
    expect(validatePanel(noArcs).ok).toBe(false);
  });

  it('rejects reversed ranges and folds (from > to) but accepts a right-to-left arc', () => {
    expect(validatePanel(array({ ranges: [{ from: 2, to: 0, state: 'range' }] })).ok).toBe(false);
    expect(validatePanel(array({ folds: [{ from: 3, to: 1 }] })).ok).toBe(false);
    expect(validatePanel(array({ arcs: [{ from: 3, to: 1, label: '5 + 8', state: 'compare' }] })).ok).toBe(true);
  });

  it('element ids are the cell indices', () => {
    expect([...panelElementIds(array() as never)]).toEqual(['0', '1', '2', '3']);
  });
});

describe('hashmap schema (VS-11)', () => {
  const map = (over: Record<string, unknown> = {}) => ({
    kind: 'hashmap',
    rows: [
      { key: 3, value: 0, state: 'default', name: 'Pens' },
      { key: 8, value: 1, state: 'new' },
    ],
    columns: ['value', 'index'],
    ...over,
  });

  it('accepts rows, a miss and a set (no values)', () => {
    expect(validatePanel(map({ miss: 10 })).ok).toBe(true);
    expect(validatePanel({ kind: 'hashmap', rows: [{ key: 'a', state: 'default' }] }).ok).toBe(true);
    expect(validatePanel({ kind: 'hashmap', rows: [] }).ok).toBe(true);
  });

  it('rejects duplicate keys and unknown states', () => {
    expect(
      validatePanel(
        map({
          rows: [
            { key: 3, value: 0, state: 'default' },
            { key: '3', value: 1, state: 'default' },
          ],
        }),
      ).ok,
    ).toBe(false);
    expect(validatePanel(map({ rows: [{ key: 3, value: 0, state: 'shiny' }] })).ok).toBe(false);
  });

  it('element ids are the keys, plus the miss row when present', () => {
    expect([...panelElementIds(map() as never)]).toEqual(['3', '8']);
    expect([...panelElementIds(map({ miss: 10 }) as never)]).toEqual(['3', '8', MISS_ID]);
  });
});

describe('pairgrid schema (VS-25)', () => {
  it('accepts upper-triangle pairs and gives i,j ids', () => {
    const s = {
      kind: 'pairgrid',
      n: 4,
      cells: [
        { i: 0, j: 1, value: 11, state: 'done' },
        { i: 1, j: 3, value: 13, state: 'found' },
      ],
    };
    expect(validatePanel(s).ok).toBe(true);
    expect([...panelElementIds(s as never)]).toEqual(['0,1', '1,3']);
  });

  it('rejects pairs on or below the diagonal, out of range, or repeated', () => {
    const base = { kind: 'pairgrid', n: 3 };
    expect(validatePanel({ ...base, cells: [{ i: 1, j: 1, value: 2, state: 'done' }] }).ok).toBe(false);
    expect(validatePanel({ ...base, cells: [{ i: 2, j: 1, value: 2, state: 'done' }] }).ok).toBe(false);
    expect(validatePanel({ ...base, cells: [{ i: 0, j: 3, value: 2, state: 'done' }] }).ok).toBe(false);
    const dup = { i: 0, j: 1, value: 2, state: 'done' };
    expect(validatePanel({ ...base, cells: [dup, dup] }).ok).toBe(false);
  });

  it('pairTotal is n(n − 1)/2', () => {
    expect([0, 1, 2, 4, 12].map(pairTotal)).toEqual([0, 0, 1, 6, 66]);
  });
});
