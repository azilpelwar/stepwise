// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { registerTestSchemas } from '../__fixtures__/testSchemas';
import {
  arcSchema,
  cellSchema,
  panelKind,
  pointerInBounds,
  pointerSchema,
  pointersOutOfBounds,
  rangeSchema,
  refinePointerBounds,
  refineSpanBounds,
} from './base';
import {
  defaultElementIds,
  hasPanelSchema,
  isExplainerKind,
  panelElementIds,
  registerPanelSchema,
  registeredPanelKinds,
  validatePanel,
} from './registry';

registerTestSchemas();

const arrayState = (pointers: Array<{ name: string; index: number }> = []) => ({
  kind: 'test-array',
  cells: [
    { value: 3, state: 'default' },
    { value: 8, state: 'active', name: 'Notebook' },
  ],
  pointers,
});

describe('registry', () => {
  it('lists registered kinds and their explainer role', () => {
    expect(hasPanelSchema('test-array')).toBe(true);
    expect(registeredPanelKinds()).toEqual(expect.arrayContaining(['test-array', 'test-map']));
    expect(isExplainerKind('test-array')).toBe(true);
    expect(isExplainerKind('test-map')).toBe(false);
    expect(isExplainerKind('nope')).toBe(false);
  });

  it('rejects an invalid kind name', () => {
    expect(() => registerPanelSchema('Bad Kind', z.object({}))).toThrow();
  });

  it('accepts a valid state', () => {
    expect(validatePanel(arrayState([{ name: 'i', index: 1 }]))).toEqual({ ok: true, kind: 'test-array' });
  });

  it('rejects an unknown kind, a missing kind and a non-object', () => {
    expect(validatePanel({ kind: 'mystery' })).toMatchObject({
      ok: false,
      errors: [expect.stringContaining('no schema')],
    });
    expect(validatePanel({ cells: [] })).toMatchObject({ ok: false });
    expect(validatePanel(null)).toMatchObject({ ok: false });
    expect(validatePanel([1])).toMatchObject({ ok: false });
  });

  it('rejects an invalid state with a path in the message', () => {
    const bad = { ...arrayState(), cells: [{ value: 3, state: 'glowing' }] };
    const v = validatePanel(bad);
    expect(v.ok).toBe(false);
    if (!v.ok) expect(v.errors[0]).toMatch(/^cells\.0\.state/);
  });

  it('rejects a scenario name over 12 characters (CT-4)', () => {
    const bad = { ...arrayState(), cells: [{ value: 1, state: 'default', name: 'ThirteenChars' }] };
    expect(validatePanel(bad).ok).toBe(false);
  });

  it('a replaced registration wins', () => {
    registerPanelSchema('test-temp', z.object({ kind: z.literal('test-temp'), n: z.number() }));
    expect(validatePanel({ kind: 'test-temp', n: 1 }).ok).toBe(true);
    registerPanelSchema('test-temp', z.object({ kind: z.literal('test-temp'), n: z.string() }));
    expect(validatePanel({ kind: 'test-temp', n: 1 }).ok).toBe(false);
  });
});

describe('EN-11 pointer bounds', () => {
  it('accepts −1 and length ("before start" / "past end")', () => {
    expect(
      validatePanel(
        arrayState([
          { name: 'lo', index: -1 },
          { name: 'hi', index: 2 },
        ]),
      ).ok,
    ).toBe(true);
  });

  it('rejects −2 and length + 1 with an EN-11 message', () => {
    for (const index of [-2, 3]) {
      const v = validatePanel(arrayState([{ name: 'j', index }]));
      expect(v.ok).toBe(false);
      if (!v.ok) expect(v.errors.join()).toMatch(/EN-11: pointer "j" index/);
    }
  });

  it('rejects a non-integer pointer index', () => {
    expect(validatePanel(arrayState([{ name: 'i', index: 0.5 }])).ok).toBe(false);
  });

  it('pointerInBounds and pointersOutOfBounds', () => {
    expect(pointerInBounds(-1, 0)).toBe(true);
    expect(pointerInBounds(0, 0)).toBe(true);
    expect(pointerInBounds(1, 0)).toBe(false);
    expect(pointersOutOfBounds([{ index: 0 }, { index: 5 }, { index: -3 }], 4)).toEqual([1, 2]);
  });
});

describe('base schemas', () => {
  it('cell, pointer, range and arc shapes', () => {
    expect(cellSchema.safeParse({ value: 'a', state: 'found' }).success).toBe(true);
    expect(cellSchema.safeParse({ value: true, state: 'found' }).success).toBe(false);
    expect(pointerSchema.safeParse({ name: '', index: 0 }).success).toBe(false);
    expect(rangeSchema.safeParse({ from: 0, to: 2, state: 'ghost', label: 'best' }).success).toBe(true);
    expect(rangeSchema.safeParse({ from: 0, to: 2, state: 'active' }).success).toBe(false);
    expect(arcSchema.safeParse({ from: 0, to: 1, label: '8 + 5 = 13', state: 'found' }).success).toBe(true);
    expect(arcSchema.safeParse({ from: 0, to: 1, state: 'found' }).success).toBe(false);
  });

  it('refineSpanBounds rejects ranges outside the cells', () => {
    const schema = z
      .object({
        kind: panelKind('test-span'),
        cells: z.array(cellSchema),
        pointers: z.array(pointerSchema),
        ranges: z.array(rangeSchema),
      })
      .superRefine(refinePointerBounds((s) => s.cells.length))
      .superRefine(
        refineSpanBounds(
          (s) => s.cells.length,
          (s) => s.ranges,
          'ranges',
        ),
      );
    registerPanelSchema('test-span', schema);
    const base = { kind: 'test-span', cells: [{ value: 1, state: 'default' }], pointers: [] };
    expect(validatePanel({ ...base, ranges: [{ from: 0, to: 0, state: 'range' }] }).ok).toBe(true);
    const v = validatePanel({ ...base, ranges: [{ from: 0, to: 1, state: 'range' }] });
    expect(v.ok).toBe(false);
    if (!v.ok) expect(v.errors[0]).toMatch(/^ranges\.0\.to/);
  });

  it('refineSpanBounds with ordered rejects from > to; without it (arcs) both directions pass', () => {
    const schema = z
      .object({
        kind: panelKind('test-order'),
        cells: z.array(cellSchema),
        pointers: z.array(pointerSchema),
        ranges: z.array(rangeSchema),
        arcs: z.array(arcSchema),
      })
      .superRefine(
        refineSpanBounds(
          (s) => s.cells.length,
          (s) => s.ranges,
          'ranges',
          { ordered: true },
        ),
      )
      .superRefine(
        refineSpanBounds(
          (s) => s.cells.length,
          (s) => s.arcs,
          'arcs',
        ),
      );
    registerPanelSchema('test-order', schema);
    const cells = [1, 2, 3].map((value) => ({ value, state: 'default' }));
    const base = { kind: 'test-order', cells, pointers: [], arcs: [] };
    expect(validatePanel({ ...base, ranges: [{ from: 0, to: 2, state: 'range' }] }).ok).toBe(true);
    expect(validatePanel({ ...base, ranges: [{ from: 1, to: 1, state: 'range' }] }).ok).toBe(true);
    const bad = validatePanel({ ...base, ranges: [{ from: 2, to: 0, state: 'range' }] });
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(bad.errors[0]).toMatch(/^ranges\.0\.from/);
    const arcs = [{ from: 2, to: 0, label: 'back', state: 'compare' }];
    expect(validatePanel({ ...base, ranges: [], arcs }).ok).toBe(true);
  });
});

describe('element ids (EN-7 targets)', () => {
  it('uses indices for cells, keys for rows, ids for nodes and r,c for 2-D cells', () => {
    expect([...defaultElementIds({ kind: 'x', cells: [{}, {}] })]).toEqual(['0', '1']);
    expect([...defaultElementIds({ kind: 'x', rows: [{ key: 5 }, { key: 'a' }] })]).toEqual(['5', 'a']);
    expect([...defaultElementIds({ kind: 'x', nodes: [{ id: 'n1' }] })]).toEqual(['n1']);
    expect([
      ...defaultElementIds({
        kind: 'x',
        cells: [
          [0, 1],
          [2, 3],
        ],
      }),
    ]).toEqual(['0,0', '0,1', '1,0', '1,1']);
    expect(defaultElementIds({ kind: 'x' }).size).toBe(0);
  });

  it('uses a kind’s own elementIds when registered', () => {
    registerPanelSchema('test-need', z.object({ kind: z.literal('test-need') }), { elementIds: () => ['probe'] });
    expect([...panelElementIds({ kind: 'test-need' })]).toEqual(['probe']);
  });
});
